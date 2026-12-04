import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Per-user label overrides: one settings record holds the full {key -> name}
// map. The client keeps names in localStorage as the source of truth (zero
// extra list calls on page load) and write-throughs here on edit. The server
// record is the per-user backup / cross-device store.

async function getRecord(b) {
  const arr = asList(await b.entities.LabelSettings.list({ limit: 1 }));
  return arr[0] || null;
}

export const saveLabelOverrides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ overrides: z.record(z.string(), z.string()) }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44();
    // Only keep non-default, non-blank overrides.
    const clean = {};
    for (const [k, v] of Object.entries(data.overrides || {})) {
      const t = String(v || "").trim();
      if (t) clean[k] = t.slice(0, 30);
    }
    const existing = await getRecord(b);
    if (existing) await b.entities.LabelSettings.update(existing.id, { overrides: clean });
    else await b.entities.LabelSettings.create({ overrides: clean });
    return { ok: true };
  });

export const resetLabelOverrides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const b = context.getBase44();
    const existing = await getRecord(b);
    if (existing) await b.entities.LabelSettings.delete(existing.id);
    return { ok: true };
  });