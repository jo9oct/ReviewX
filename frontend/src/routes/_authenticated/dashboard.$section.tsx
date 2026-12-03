import { createFileRoute, redirect } from "@tanstack/react-router";
import { isView } from "@/lib/review-store";

export const Route = createFileRoute("/_authenticated/dashboard/$section")({
  beforeLoad: ({ params }) => {
    if (!isView(params.section) || params.section === "dashboard") {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: () => null,
});
