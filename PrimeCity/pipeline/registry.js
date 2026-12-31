// Preserve numeric garage IDs because exchanges and parked lots use them.
const ids = new Map();
let previous = "",
  pending;
export function refresh(fleet, render) {
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch("/api/assets", { cache: "no-store" });
    if (!response.ok)
      throw Error("Restart the Prime City server for folder scans");
    const rows = await response.json();
    const signature = JSON.stringify(rows);
    if (signature === previous) return;
    const current = new Set(rows.map((r) => r.id));
    for (const [id, index] of ids)
      if (!current.has(id)) fleet[index].unlisted = true;
    for (const r of rows.filter((r) => r.kind === "cars")) {
      if (!ids.has(r.id)) ids.set(r.id, fleet.length);
      fleet[ids.get(r.id)] = [
        r.name,
        r.file,
        r.length || 4.65,
        0,
        r.wheels || [],
        r,
      ];
    }
    render(rows.filter((r) => r.kind === "characters"));
    previous = signature;
  })().finally(() => (pending = null));
  return pending;
}
