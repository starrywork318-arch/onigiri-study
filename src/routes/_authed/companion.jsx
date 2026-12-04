import { createFileRoute } from "@tanstack/react-router";
import Companion from "@/components/arcade/Companion";

export const Route = createFileRoute("/_authed/companion")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Study Companion" },
      { name: "description", content: "A tiny 8-bit Pac-Man study companion: focus timer, today's checklist and a daily quote." },
    ],
  }),
  component: CompanionPage,
});

function CompanionPage() {
  return <Companion />;
}