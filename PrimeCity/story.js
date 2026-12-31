// The city and both leads share a timeline. Checkpoints persist at chapter boundaries.
export const names = ["Rafi", "Dani"];
export const cameras = [
  [10.4, 51, -1, 0.52],
  [-10.4, 31, 1, 0.46],
  [118.4, 46, -1, 0.48],
  [-97.6, 54, -1, 0.38],
  [-10.4, -42, 1, 0.35],
  [97.6, -55, 1, -0.4],
  [-118.4, -42, 1, 0.4],
  [10.4, 167, -1, -0.4],
].map(([x, z, dx, dz], id) => ({
  id,
  x,
  z,
  angle: Math.atan2(dz, dx),
  offline: 0,
}));
export const arc = 0.59,
  range = 31;
export function inCone(c, p) {
  const x = p.x - c.x,
    z = p.z - c.z,
    r = Math.hypot(x, z);
  return (
    !c.offline &&
    r > 1.6 &&
    r <= range &&
    x * Math.cos(c.angle) + z * Math.sin(c.angle) >= Math.cos(arc) * r
  );
}
const onFoot = (lead, x, z, label, line) => ({
  lead,
  x,
  z,
  mode: "foot",
  label,
  line,
});
const camera = (id, line) => ({
  ...onFoot(1, cameras[id].x, cameras[id].z, "Disable camera · I", line),
  camera: id,
});
const park = (x, z, label, line) => ({
  lead: 0,
  x,
  z,
  label,
  line,
  mode: "park",
});
export const chapters = [
  {
    title: "The Missing Hour",
    kind: "01 / Night Shift",
    pay: 900,
    brief:
      "A dockworker has vanished. Rafi finds her recorder. Dani checks the street feed for a missing hour.",
    stops: [
      onFoot(
        0,
        11,
        54,
        "Find Mina’s recorder",
        "Mina • If I go quiet, look under the east palms.",
      ),
      camera(1, "Dani • I can pull a copy before the feed resets."),
      onFoot(
        1,
        -11.2,
        46,
        "Read the backup",
        "Rafi • Check the backup by the hotel.",
      ),
    ],
    ending: "Dani • They cut an hour. One frame shows a van at the marina.",
  },
  {
    title: "A False Manifest",
    kind: "02 / Night Shift",
    pay: 1400,
    brief:
      "The van used a forged permit. Rafi follows the paper trail while Dani checks who signed it.",
    stops: [
      park(
        106,
        46,
        "Park by the docks",
        "Rafi • Taking the car east. Check the plate for me.",
      ),
      onFoot(
        0,
        119,
        49,
        "Collect the dock permit",
        "Mina • Find my permit on the waterfront.",
      ),
      onFoot(
        1,
        -11,
        65,
        "Trace the signature",
        "Dani • That signature belongs to the night editor.",
      ),
    ],
    ending:
      "Dani • Mina is safe. The editor has a copy of the original footage.",
  },
  {
    title: "First Edition",
    kind: "03 / Night Shift",
    pay: 2200,
    brief:
      "Get the evidence to the press. Dani cuts the relay. Rafi draws the patrol away and delivers the recording.",
    stops: [
      camera(0, "Dani • The relay on Ocean Drive feeds every newsroom."),
      {
        ...onFoot(
          0,
          11.2,
          75,
          "Recover the tape",
          "Rafi • The case has an alarm. I’ll lose them.",
        ),
        alarm: true,
      },
      park(
        -106,
        52,
        "Park by the press room",
        "Dani • Break contact before you reach West Point.",
      ),
    ],
    ending: "Mina • We’re live. They can’t erase that hour again.",
  },
  {
    title: "The Second Copy",
    kind: "04 / Dubai",
    pay: 3200,
    brief:
      "An insurance clerk found the same permit number on another shipment. Trace its journey from Deira to the marina.",
    stops: [
      onFoot(
        1,
        34966,
        -31744.45,
        "Meet the clerk in Deira",
        "Dani • The clerk has agreed to meet us in Deira. Bring the original.",
      ),
      park(
        29157.3,
        -22133.1,
        "Park in Business Bay",
        "Rafi • The address is a forwarding office. I'll check the loading dock.",
      ),
      onFoot(
        0,
        16406.5,
        -11019.4,
        "Collect the seal at Dubai Marina",
        "Mina • Look for a blue seal. The number is stamped on its back.",
      ),
    ],
    ending: "Rafi • Paris customs. The seal came from a train station.",
  },
  {
    title: "Carbon Paper",
    kind: "05 / Paris",
    pay: 4100,
    brief:
      "A paper archive in Paris holds the only record the editor could not overwrite.",
    stops: [
      onFoot(
        1,
        64500.4,
        -8998.8,
        "Find the archivist at Bastille",
        "Dani • Meet me in Bastille. The archivist knows who signed the duplicate.",
      ),
      onFoot(
        1,
        63791.6,
        -9571.3,
        "Read the ledger in Le Marais",
        "Mina • The handwriting changes on page nine. Check the time beside it.",
      ),
      park(
        62545.8,
        -12314.6,
        "Move the ledger to Montmartre",
        "Rafi • I'll take the original up to Montmartre. Make a copy for Tokyo.",
      ),
    ],
    ending: "Dani • The clocks were fine. Someone changed the date.",
  },
  {
    title: "Tomorrow's News",
    kind: "06 / Tokyo",
    pay: 5600,
    brief:
      "Compare the two recordings, find the original timestamp and get Mina's account on air.",
    stops: [
      park(
        88820.4,
        -13693.8,
        "Park at Ginza",
        "Rafi • There's a broadcast truck waiting in Ginza.",
      ),
      onFoot(
        1,
        89537.7,
        -16848.3,
        "Compare the tapes in Akihabara",
        "Dani • The audio runs a day ahead. I can line up the station bells.",
      ),
      onFoot(
        1,
        83098.3,
        -15905.4,
        "Deliver the recording in Shinjuku",
        "Mina • Bring the tape to Shinjuku. I'm ready to go on record.",
      ),
    ],
    ending: "Mina • This is my voice. This time you get the whole hour.",
  },
];
export function storyJob(id) {
  const spec = chapters[id];
  return {
    story: true,
    id,
    spec,
    step: 0,
    left: null,
    get goal() {
      return spec.stops[this.step];
    },
    tick(dt, p, inside, speed, hot, lead, disabled) {
      const g = this.goal;
      if (!g || lead !== g.lead || (g.mode === "foot") === inside) return;
      if (Math.hypot(g.x - p.x, g.z - p.z) > (inside ? 6 : 2.8)) return;
      if (inside && (hot || speed > 5)) return;
      if (g.camera !== undefined && g.camera !== disabled) return;
      this.step++;
      return !this.goal ? "paid" : g.alarm ? "alarm" : "next";
    },
  };
}
