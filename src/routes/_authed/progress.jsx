import { createFileRoute } from "@tanstack/react-router";
import ProgressDashboard from "@/components/progress/ProgressDashboard";

export const Route = createFileRoute("/_authed/progress")({
  ssr: false,
  head: () => ({ meta: [{ title: "Mastery progress" }] }),
  component: ProgressDashboard,
});