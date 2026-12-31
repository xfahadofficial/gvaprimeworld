import initJolt from "../node_modules/jolt-physics/dist/jolt-physics.wasm.js";
import { Vector3 as V, Quaternion } from "three";
const J = await initJolt();
const fixed = 0,
  moving = 1,
  wake = J.EActivation_Activate;
const v = new J.Vec3(),
  p = new J.RVec3(),
  q = new J.Quat();
function xyz(out, a) {
  out.Set(a.x, a.y, a.z);
  return out;
}
function rot(a) {
  q.Set(a.x, a.y, a.z, a.w);
  return q;
}
function copy(out, a) {
  return out.set(a.GetX(), a.GetY(), a.GetZ());
}
const identity = new Quaternion();

// One Jolt world for every vehicle. Three and the query world both use +Y up,
// metres and -Z forward. Never integrate the same body in both engines.
export function simulation() {
  const settings = new J.JoltSettings();
  settings.mMaxWorkerThreads = 0;
  settings.mMaxBodies = 8192;
  settings.mMaxBodyPairs = 4096;
  settings.mMaxContactConstraints = 2048;
  const pairs = new J.ObjectLayerPairFilterTable(2);
  pairs.EnableCollision(fixed, moving);
  pairs.EnableCollision(moving, moving);
  const layers = new J.BroadPhaseLayerInterfaceTable(2, 2);
  for (let i = 0; i < 2; i++) {
    const layer = new J.BroadPhaseLayer(i);
    layers.MapObjectToBroadPhaseLayer(i, layer);
    J.destroy(layer);
  }
  settings.mObjectLayerPairFilter = pairs;
  settings.mBroadPhaseLayerInterface = layers;
  settings.mObjectVsBroadPhaseLayerFilter =
    new J.ObjectVsBroadPhaseLayerFilterTable(layers, 2, pairs, 2);
  const system = new J.JoltInterface(settings);
  J.destroy(settings);
  const bodies = system.GetPhysicsSystem().GetBodyInterface();
  function create(shape, pos, rotation, options) {
    const dynamic = !!options.mass;
    const type = dynamic
      ? J.EMotionType_Dynamic
      : options.mobile
        ? J.EMotionType_Kinematic
        : J.EMotionType_Static;
    const config = new J.BodyCreationSettings(
      shape,
      xyz(p, pos),
      rot(rotation),
      type,
      dynamic ? moving : fixed,
    );
    config.mFriction = options.friction ?? 0.45;
    config.mRestitution = 0.07;
    if (dynamic) {
      config.mOverrideMassProperties =
        J.EOverrideMassProperties_CalculateInertia;
      config.mMassPropertiesOverride.mMass = options.mass;
      config.mMotionQuality = J.EMotionQuality_LinearCast;
      config.mLinearDamping = 0.005;
      config.mAngularDamping = options.damping ?? 1.7;
      if (options.upright)
        config.mAllowedDOFs =
          J.EAllowedDOFs_TranslationX |
          J.EAllowedDOFs_TranslationY |
          J.EAllowedDOFs_TranslationZ |
          J.EAllowedDOFs_RotationY;
    }
    const body = bodies.CreateBody(config);
    J.destroy(config);
    bodies.AddBody(body.GetID(), dynamic ? wake : J.EActivation_DontActivate);
    return body;
  }
  function box(half, pos, rotation = identity, options = {}) {
    const shape = new J.BoxShape(
      xyz(v, half),
      Math.min(0.035, half.x * 0.5, half.y * 0.5, half.z * 0.5),
    );
    return create(shape, pos, rotation, options);
  }
  function remove(body) {
    const id = body.GetID();
    bodies.RemoveBody(id);
    bodies.DestroyBody(id);
  }
  // Immutable triangle soup shared with Rapier. Vertex winding points
  // outward, so the vehicle solver sees the same walls as pedestrians.
  function mesh(positions) {
    const tris = new J.TriangleList();
    tris.resize(positions.length / 9);
    // Read the actual stride of this WASM binding once. Wrapping every
    // vertex individually retains hundreds of thousands of cache entries.
    const first = J.getPointer(tris.at(0).get_mV(0));
    const stride =
      positions.length > 9 ? J.getPointer(tris.at(1).get_mV(0)) - first : 36;
    if (
      stride < 36 ||
      stride % 4 ||
      J.getPointer(tris.at(0).get_mV(2)) - first !== 24
    )
      throw Error("Unexpected Jolt triangle layout");
    const heap = J.HEAPF32;
    for (
      let n = 0, dst = first / 4;
      n < positions.length;
      n += 9, dst += stride / 4
    )
      for (let j = 0; j < 9; j++) heap[dst + j] = positions[n + j];
    const cfg = new J.MeshShapeSettings(tris);
    J.destroy(tris);
    const result = cfg.Create();
    if (result.HasError()) throw Error("Invalid district collider");
    const b = create(result.Get(), new V(), identity, {});
    J.destroy(result);
    J.destroy(cfg);
    return b;
  }
  function terrain(values, n, spacing, origin) {
    const cfg = new J.HeightFieldShapeSettings();
    cfg.mSampleCount = n;
    cfg.mScale.Set(spacing, 1, spacing);
    cfg.mBitsPerSample = 8;
    const samples = cfg.mHeightSamples;
    samples.resize(values.length);
    J.HEAPF32.set(values, J.getPointer(samples.data()) / 4);
    const result = cfg.Create();
    if (result.HasError()) throw Error("Jolt terrain generation failed");
    const b = create(result.Get(), origin, identity, {});
    J.destroy(result);
    J.destroy(cfg);
    return b;
  }
  function vehicle(half, pos, rotation, options) {
    const b = box(half, pos, rotation, options);
    const position = new V(),
      linear = new V(),
      angular = new V(),
      orientation = new Quaternion(),
      point = new V();
    return {
      native: b,
      translation: () => copy(position, b.GetPosition()),
      rotation: () => {
        const a = b.GetRotation();
        return orientation.set(a.GetX(), a.GetY(), a.GetZ(), a.GetW());
      },
      linvel: () => copy(linear, b.GetLinearVelocity()),
      angvel: () => copy(angular, b.GetAngularVelocity()),
      velocityAtPoint(pt) {
        return point
          .subVectors(pt, this.translation())
          .cross(this.angvel())
          .negate()
          .add(this.linvel());
      },
      setTranslation(a) {
        bodies.SetPosition(b.GetID(), xyz(p, a), wake);
      },
      setRotation(a) {
        bodies.SetRotation(b.GetID(), rot(a), wake);
      },
      setLinvel(a) {
        bodies.SetLinearVelocity(b.GetID(), xyz(v, a));
      },
      setAngvel(a) {
        bodies.SetAngularVelocity(b.GetID(), xyz(v, a));
      },
      applyImpulse(a) {
        bodies.AddImpulse(b.GetID(), xyz(v, a));
      },
      applyImpulseAtPoint(a, pt) {
        bodies.AddImpulse(b.GetID(), xyz(v, a), xyz(p, pt));
      },
      applyTorqueImpulse(a) {
        bodies.AddAngularImpulse(b.GetID(), xyz(v, a));
      },
      destroy() {
        remove(b);
      },
    };
  }
  return {
    box,
    mesh,
    remove,
    vehicle,
    terrain,
    move(b, pos, rotation, dt) {
      bodies.MoveKinematic(b.GetID(), xyz(p, pos), rot(rotation), dt);
    },
    step(dt) {
      system.Step(dt, 1);
    },
    dispose() {
      J.destroy(system);
    },
  };
}
