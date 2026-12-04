import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Proof-of-concept endpoint for the future native macOS companion. It reuses
// the SAME data path as the existing getActiveFocus server function (filter the
// caller's active FocusSession) without duplicating any reward / single-active-
// session logic and without modifying focus-fns.js. requireUserRoute rejects
// anonymous and invalid-token callers with 401; context.getBase44() acts as the
// caller, so FocusSession RLS scopes the result to that user's own records.
export const Route = createFileRoute("/api/companion/get-active-focus")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        const base44 = context.getBase44();
        const existing = asList(await base44.entities.FocusSession.filter({ active: true }));
        return Response.json({ session: existing[0] || null });
      },
    },
  },
});