import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Per-user inline-text overrides: one record holds the full {key -> wording}
// map. The client keeps the map in localStorage for instant display and
// write-throughs here on edit. Loaded once on mount via this server function
// (an RPC, not a client entity_list call) so edits survive a localStorage clear
// and sync across devices.

async function getRecord(b) {
  const arr = asList(await b.entities.TextOverride.list({ limit: 1 }));
  return arr[0] || null;
}

export const getTextOverrides = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const b = context.getBase44();
    const rec = await getRecord(b);
    return { overrides: rec?.overrides || {} };
  });

export const saveTextOverrides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ overrides: z.record(z.string(), z.string()) }))
  .handler(async ({ data, context }) => {
    const b = context.getBase44();
    const clean = {};
    for (const [k, v] of Object.entries(data.overrides || {})) {
      const t = String(v || "").trim();
      if (t) clean[k] = t.slice(0, 2000);
    }
    const existing = await getRecord(b);
    if (existing) await b.entities.TextOverride.update(existing.id, { overrides: clean });
    else await b.entities.TextOverride.create({ overrides: clean });
    return { ok: true };
  });

export const resetTextOverrides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const b = context.getBase44();
    const existing = await getRecord(b);
    if (existing) await b.entities.TextOverride.delete(existing.id);
    return { ok: true };
  });