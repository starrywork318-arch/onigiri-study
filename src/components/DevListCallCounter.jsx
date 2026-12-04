import { useEffect, useState } from "react";
import { listCallCount } from "@/lib/study-cache";

// Dev-only counter of client entity_list calls (list/filter/count/aggregate)
// made in the last 60s, shown as a fixed badge so you can watch the rate limit.
export default function DevListCallCounter() {
  const [n, setN] = useState(() => (typeof listCallCount === "function" ? listCallCount() : 0));
  useEffect(() => {
    const id = setInterval(() => setN(listCallCount()), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 rounded-full border border-[#E2D8C7] bg-white/90 px-2.5 py-1 font-mono text-[10px] text-[#5B5A54] shadow-sm">
      {n} list/60s
    </div>
  );
}