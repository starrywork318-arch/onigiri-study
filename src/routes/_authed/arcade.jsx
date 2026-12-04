import { createFileRoute } from "@tanstack/react-router";
import StudyAdventure from "@/components/arcade/StudyAdventure";

export const Route = createFileRoute("/_authed/arcade")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Study Adventure · Arcade" },
      { name: "description", content: "A Pac-Man-inspired study arcade. Focus to unlock rewards, then explore the maze." },
    ],
  }),
  component: ArcadePage,
});

function ArcadePage() {
  return <StudyAdventure />;
}