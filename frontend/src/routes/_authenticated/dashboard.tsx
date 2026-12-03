import { lazy, Suspense, useEffect } from "react";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { useAuthStore, normalizeRole } from "@/lib/auth-store";
import { isView, useReviewStore } from "@/lib/review-store";

const ReviewPlatform = lazy(() =>
  import("@/components/review-platform").then((module) => ({
    default: module.ReviewPlatform,
  })),
);

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Workspace — ReviewX" },
      {
        name: "description",
        content: "Review code, investigate findings, and manage your ReviewX workspace.",
      },
      { property: "og:title", content: "Workspace — ReviewX" },
      { property: "og:description", content: "Your automated code review workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardRoute,
});

function DashboardRoute() {
  const { user } = Route.useRouteContext();
  const authUser = useAuthStore((s) => s.user) || user;
  const pathname = useLocation({ select: (location) => location.pathname });
  const setRole = useReviewStore((s) => s.setRole);
  const setView = useReviewStore((s) => s.setView);
  const setUserName = useReviewStore((s) => s.setUserName);
  const setUserEmail = useReviewStore((s) => s.setUserEmail);

  useEffect(() => {
    if (authUser) {
      if (authUser.name) setUserName(authUser.name);
      if (authUser.email) setUserEmail(authUser.email);
      if (authUser.role) setRole(normalizeRole(authUser.role));
      const section = pathname.split("/")[2];
      if (section && isView(section)) setView(section);
    }
  }, [authUser, pathname, setRole, setView, setUserName, setUserEmail]);

  return (
    <>
      <Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-background">
            <LoaderCircle className="size-8 animate-spin text-primary" />
          </div>
        }
      >
        <ReviewPlatform />
      </Suspense>
      <Outlet />
    </>
  );
}
