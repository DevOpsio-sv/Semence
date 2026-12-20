import { useEffect } from "react";

export function PlannerScroll({ active }: { active: boolean }) {
  useEffect(() => {
    if (!active) return;
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById("planner-result")?.scrollIntoView({ block: "start" });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active]);
  return null;
}
