import { createFileRoute } from "@tanstack/react-router";
import SetFamiliarityScreen from "@/components/SetFamiliarityScreen";

export const Route = createFileRoute("/_authed/set-familiarity/$examId")({
  ssr: false,
  head: () => ({ meta: [{ title: "Set familiarity" }] }),
  component: Page,
});

function Page() {
  const { examId } = Route.useParams();
  return <SetFamiliarityScreen examId={examId} />;
}