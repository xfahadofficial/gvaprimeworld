import { T } from "../core.js";

// Hub in aligned vehicle millimetres, backward tilt in radians, rim envelope.
// A model can share a single material batch between the steering and dashboard.
const hubs = {
  0: [-351,734,-310,.28,185],
  1: [-325,704,-449,.31,185],
  2: [-317,734,-342,.38,195],
  3: [-364,873,-189,.36,202],
  4: [-410,886,-475,.38,198],
  5: [-291,689,-202,.20,166],
  6: [-370,789,308,.25,194],
  7: [-284,691,-486,.35,163],
  8: [-368,868,-222,.35,195],
  9: [-321,919,-431,.26,190],
  10: [-376,718,-372,.04,176],
  11: [-337,777,-476,.34,190],
  12: [-367,815,-350,.40,188],
  16: [-378,917,-336,.40,198],
  17: [-370,829,-316,.40,195],
  18: [-307,753,-36,.17,177],

  23: [-359,857,-471,.36,195],
  24: [-361,771,-398,.38,194],
  25: [-404,926,-382,.24,177],
};

export function bindColumn(root, id) {
  if (!hubs[id] || root.userData.fallback) return;
  const [x,y,z,tilt,mm] = hubs[id], radius = mm / 1000;
  const column = new T.Group(), rim = new T.Group();
  column.position.set(x/1000,y/1000,z/1000);
  column.rotation.x = -tilt;
  rim.name = "SteeringRim";
  column.add(rim);
  column.updateMatrix();
  root.updateMatrixWorld(true);
  const inv = new T.Matrix4().multiplyMatrices(root.matrixWorld,column.matrix).invert();
  const v = new T.Vector3(), bounds = new T.Box3();
  const area = new T.Box3(new T.Vector3(-radius,-radius,-.08),new T.Vector3(radius,radius,.065));
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
    const g = mesh.geometry, pos = g.attributes.position;
    const local = new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!bounds.copy(g.boundingBox).applyMatrix4(local).intersectsBox(area)) return;
    const hits = new Uint8Array(pos.count);
    let count = 0;
    for (let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i).applyMatrix4(local);
      const r2 = v.x*v.x + v.y*v.y;
      if (r2 < radius*radius && v.z < .065 && v.z > (r2 < .012 ? -.08 : -.044)) {
        hits[i]=1;
        count++;
      }
    }
    if (!count) return;
    // Keep original normals, paint, UVs and vertex buffers. Only indices change.
    const moving = [], fixed = [], index = g.index?.array;
    for (let i=0,n=index?.length ?? pos.count;i<n;i+=3) {
      const a=index?index[i]:i, b=index?index[i+1]:i+1, c=index?index[i+2]:i+2;
      (hits[a]+hits[b]+hits[c]>=2 ? moving : fixed).push(a,b,c);
    }
    if (!moving.length) return;
    const part = indices => {
      const geometry = new T.BufferGeometry();
      for (const [key,attr] of Object.entries(g.attributes)) geometry.setAttribute(key,attr);
      geometry.setIndex(indices);
      return geometry;
    };
    const piece = new T.Mesh(part(moving),mesh.material);
    piece.matrixAutoUpdate = false;
    piece.matrix.copy(local);
    piece.renderOrder = mesh.renderOrder;
    rim.add(piece);
    if (fixed.length) mesh.geometry = part(fixed);
    else mesh.visible = false;
  });
  if (rim.children.length) root.add(column);
}

export const steeringAngle = d => .82 * Math.tanh((d.steer ?? d.turn ?? 0) * 3.3);

// The 330i uses a weighted wheel bone whose local Y points away from the driver.
const controllers = new WeakMap();
export function connectSteering(root) {
  const wheel = root.getObjectByName("SteeringRim");
  const bone = !wheel && root.getObjectByName("steeringwheel_074");
  const rest = bone && bone.quaternion.clone();
  controllers.set(root, angle => {
    if (wheel) wheel.rotation.z = angle;
    else if (bone) {
      bone.quaternion.copy(rest);
      bone.rotateY(-angle);
    }
  });
}

export function turnSteering(root, input) {
  if (!controllers.has(root)) connectSteering(root);
  controllers.get(root)(steeringAngle(input));
}
