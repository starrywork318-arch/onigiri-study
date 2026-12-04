import { createFileRoute } from "@tanstack/react-router";
import ArcadeGame from "@/components/arcade/ArcadeGame";

export const Route = createFileRoute("/_authed/arcade")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Knowledge Maze · Arcade" },
      { name: "description", content: "A Pac-Man-inspired study arcade. Earn XP from study tasks and explore the knowledge maze." },
    ],
  }),
  component: ArcadePage,
});

function ArcadePage() {
  return <ArcadeGame />;
}