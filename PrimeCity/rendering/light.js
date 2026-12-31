import * as T from "three";
const pixels = new Uint8Array(64 * 64 * 4);
for (let i = 0; i < 4096; i++) {
  const r = Math.hypot((i % 64) - 31.5, (i >> 6) - 31.5) / 32;
  pixels.set([255, 255, 255, 255 * Math.pow(Math.max(0, 1 - r), 3)], 4 * i);
}
const map = new T.DataTexture(pixels, 64, 64);
map.magFilter = T.LinearFilter;
map.needsUpdate = true;
export function emitter(parent, color, width, height) {
  const m = new T.Sprite(
    new T.SpriteMaterial({
      color,
      map,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
    }),
  );
  m.scale.set(width, height, 1);
  m.material.color.multiplyScalar(3);
  m.visible = false;
  parent.add(m);
  return m;
}
