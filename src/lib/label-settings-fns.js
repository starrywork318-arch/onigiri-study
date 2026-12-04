import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Per-user label overrides: one settings record holds the full {key -> name}
// map. The client keeps names in localStorage for instant display and
// write-throughs here on edit. On mount it also reads the server record (via
// this server function — an RPC, not a client entity_list call, so the client
// list-call counter is unchanged) so names survive a localStorage clear and
// sync across devices.

async function getRecord(b) {
  const arr = asList(await b.entities.LabelSettings.list({ limit: 1 }));
  return arr[0] || null;
}

export const getLabelSettings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const b = context.getBase44();
    const rec = await getRecord(b);
    return { overrides: rec?.overrides || {} };
  });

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