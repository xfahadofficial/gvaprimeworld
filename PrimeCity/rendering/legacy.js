// Older glTF exports store diffuse color in the spec/gloss extension.
// Convert that channel before GLTFLoader resolves textures. Keep the original
// diffuse UV selection, and approximate smoothness with a uniform roughness.
export function legacyDiffuse(parser) {
  const name = "KHR_materials_pbrSpecularGlossiness";
  return {
    name,
    beforeRoot() {
      for (const m of parser.json.materials ?? []) {
        const spec = m.extensions?.[name];
        if (!spec || m.pbrMetallicRoughness) continue;
        m.pbrMetallicRoughness = {
          baseColorFactor: spec.diffuseFactor ?? [1, 1, 1, 1],
          baseColorTexture: spec.diffuseTexture,
          metallicFactor: 0,
          roughnessFactor: Math.max(0.12, 1 - (spec.glossinessFactor ?? 0.5)),
        };
      }
    },
  };
}
