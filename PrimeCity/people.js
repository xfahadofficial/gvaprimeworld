import { assets } from "./config.js";
import { models } from "./models.js";
// The original library is a flat mixed folder. Never infer a character from
// a skin alone – several car files also contain skinning data.
const labels = new Map([
  [assets.player, "Courier"],
  [assets.police, "Investigator"],
  [
    "imports/Meshy_AI_Midnight_Avenger_0326030156_texture.glb",
    "Midnight Avenger",
  ],
  ["motu_patlu.glb", "Motu Patlu · Static"],
  ["motu_patlu (1).glb", "Motu Patlu · Rigged"],
  ["lady_dimitrescu_resident_evil_t-pose_3d_model.glb", "Lady Dimitrescu"],
  ["victor_von_doom.glb", "Victor von Doom"],
  ["siren_head_resurrection_-_siren_head.glb", "Siren Head"],
  ["imran_khan_ex_pm_of_pakistan.glb", "Imran Khan"],
  ["maryam_nawaz_noon_league_pti.glb", "Maryam Nawaz"],
  ["nawaz_sharif_noon_league_pti.glb", "Nawaz Sharif"],
  ["pakistan_prime_minister_shahbaz_shareef.glb", "Shahbaz Shareef"],
]);
const supplied = [...labels].flatMap(([file, name]) => {
  const item = models.find((m) => m.file === file);
  return item ? [{ file, name, mb: item.mb }] : [];
});
export const isCharacter = (file) => labels.has(file);
export function characterRoster(drops = []) {
  return [...supplied, ...drops.filter((m) => !labels.has(m.file))];
}
