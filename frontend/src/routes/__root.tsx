// STATUS: UPDATED

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import { type ReactNode } from "react";

import { Toaster } from "@/components/toaster";
import { FeedbackWidget } from "@/components/feedback-widget";
import { STORAGE_KEYS } from "@/lib/constants";
import { useAuthStore } from "@/lib/auth-store";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  const errorMessage = error instanceof Error ? error.message : String(error);

  const errorStack = error instanceof Error ? error.stack : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>

        {error != null && (
          <div className="mt-4 max-h-48 overflow-auto rounded bg-destructive/10 p-3 text-left font-mono text-xs text-destructive">
            <p className="font-semibold">{errorMessage}</p>

            {errorStack && (
              <pre className="mt-2 whitespace-pre-wrap text-[10px] text-muted-foreground">
                {errorStack}
              </pre>
            )}
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Inline script injected into <head> before first paint.
 *
 * Reads the stored theme preference from localStorage and, if none is found,
 * falls back to the OS-level prefers-color-scheme. Applies the matching theme
 * classes to <html> synchronously so there is never a flash of the wrong theme.
 *
 * Runs as a blocking (non-deferred) script so it executes before any CSS is
 * applied. The storage key must be kept in sync with STORAGE_KEYS.THEME.
 */
const THEME_INIT_SCRIPT = `(function(){
  var stored = null;
  try {
    stored = localStorage.getItem(${JSON.stringify(STORAGE_KEYS.THEME)});
  } catch(e) {}
  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  var isLight = stored === 'light' || (!stored && !prefersDark);
  document.documentElement.classList.toggle('light', isLight);
  document.documentElement.classList.toggle('dark', !isLight);
  document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
})();`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "ReviewX" },
      { name: "description", content: "Automated code review workspace." },
      { name: "author", content: "ReviewX" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "icon",
        href: "/my-icon.png?v=2",
        type: "image/png",
        sizes: "any",
      },
      { rel: "stylesheet", href: appCss },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
      },
    ],
    scripts: [
      // Blocking script — must run before CSS paints to avoid theme flash.
      { children: THEME_INIT_SCRIPT },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const showFeedbackWidget = useAuthStore(
    (state) =>
      state.status === "authenticated" &&
      state.user !== null &&
      state.user.role !== "platform_admin" &&
      state.user.role !== "platform",
  );

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {showFeedbackWidget && <FeedbackWidget />}
      <Toaster />
    </QueryClientProvider>
  );
}
