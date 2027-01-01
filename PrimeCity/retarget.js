import { Quaternion, Vector3, Group } from "three";

// Character Creator, Mixamo and Blender all use different local axes. Work
// from measured rest vectors, then convert driver deltas into each bind frame.
export function landmarks(root) {
  const joints = {};
  root.traverse((n) => {
    if (!n.isBone) return;
    const name = n.name
      .toLowerCase()
      .replace(/(?:_\d+)+$/, "")
      .replace(/_bn$/, "")
      .replace(/^mixamorig/, "")
      .replace(/^cc_base_/, "");
    if (/^(spine1?|chest)$/.test(name)) {
      joints.spine = n;
      return;
    }
    if (name === "head") {
      joints.head = n;
      return;
    }
    const i = /^right|^r[._-]|[._-]r$/.test(name)
      ? 1
      : /^left|^l[._-]|[._-]l$/.test(name)
        ? 0
        : -1;
    if (i < 0) return;
    const part = name
      .replace(/^right|^left|^[lr][._-]|[._-][lr]$/g, "")
      .replaceAll("_", "");
    const key = {
      arm: "arm",
      upperarm: "arm",
      forearm: "elbow",
      lowerarm: "elbow",
      elbow: "elbow",
      hand: "hand",
      wrist: "hand",
      upleg: "thigh",
      thigh: "thigh",
      knee: "knee",
      shin: "knee",
      calf: "knee",
      leg: "knee",
      ankle: "foot",
      foot: "foot",
    }[part];
    if (key) joints[key + i] = n;
  });
  return joints;
}
export function retarget(root, joints, driver) {
  const q = () => new Quaternion();
  const targets = [];
  const world = (n) => n.getWorldQuaternion(q());
  const position = (n) => n.getWorldPosition(new Vector3());
  const down = new Vector3(0, -1, 0);
  const bind = (name, bone, child, direction, parentDelta) => {
    if (!bone) return;
    const bindAxis = child
      ? position(child).sub(position(bone)).normalize()
      : null;
    const correction =
      bindAxis?.lengthSq() > 0.9
        ? q().setFromUnitVectors(bindAxis, direction)
        : q();
    const toParent = world(bone.parent).invert();
    // Child compensation cancels the parent's initial A/T-pose correction.
    if (parentDelta) toParent.multiply(parentDelta.clone().invert());
    const target = driver.getObjectByName(name);
    targets.push({
      bone,
      target,
      toParent,
      rest: correction.clone().multiply(world(bone)),
    });
    return correction;
  };
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1,
      side = new Vector3(s, 0, 0);
    const arm = bind("arm" + s, joints["arm" + i], joints["elbow" + i], side);
    bind("elbow" + s, joints["elbow" + i], joints["hand" + i], side, arm);
    const leg = bind(
      "thigh" + s,
      joints["thigh" + i],
      joints["knee" + i],
      down,
    );
    bind("knee" + s, joints["knee" + i], joints["foot" + i], down, leg);
  }
  bind("spine", joints.spine);
  bind("head", joints.head);
  const grip = new Group(),
    hand = joints.hand1;
  const proxyGrip = new Group();
  driver.grip.add(proxyGrip);
  if (hand) {
    hand.add(grip);
    grip.scale.setScalar(
      1 / Math.max(0.0001, Math.abs(hand.getWorldScale(new Vector3()).x)),
    );
  } else root.add(grip);
  root.grip = grip;
  const hips = driver.getObjectByName("hips"),
    frame = q(),
    parent = q();
  const model = root.children[0],
    base = model.position.clone();
  // Use the model's own jaw blend shape when exported with one.
  const mouth=[];
  root.traverse(m=>{
    if(m.morphTargetInfluences)for(const [name,i] of Object.entries(m.morphTargetDictionary||{})){
      if(/^(jawOpen|mouthOpen|viseme_aa)$/i.test(name)){mouth.push([m,i]);break}
    }
  });
  let talkPhase=0;
  root.pose = (...args) => {
    talkPhase+=args[0]||0;
    for(const [m,i] of mouth)m.morphTargetInfluences[i]=args[9]?.speaking?.16+.47*Math.abs(Math.sin(talkPhase*12)):0;
    driver.pose(...args);
    for (const { bone, target, toParent, rest } of targets)
      bone.quaternion.copy(toParent).multiply(target.quaternion).multiply(rest);
    model.position.copy(base).add(hips.position);
    model.position.y -= 0.95;
    driver.grip.getWorldQuaternion(frame);
    if (hand) {
      // Keep the barrel parallel to the driver even if the wrist rolls.
      hand.getWorldQuaternion(grip.quaternion).invert();
      root.getWorldQuaternion(parent);
      grip.quaternion.multiply(parent).multiply(frame);
    } else {
      driver.grip.getWorldPosition(grip.position);
      grip.quaternion.copy(frame);
    }
  };
  root.userData.fit = "retargeted skeleton";
  root.pose(0.04, 0);
  return root;
}
