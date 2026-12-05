import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState, lazy, Suspense, type ReactNode } from "react";

import appCss from "../styles.css?url";
import faviconUrl from "@/assets/logo-round.jpeg";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { PageTransition } from "@/components/motion/page-transition";
import { RouteProgress } from "@/components/motion/top-progress";

const SiteFooter = lazy(() =>
  import("@/components/site-footer").then((m) => ({ default: m.SiteFooter })),
);
const MobileBottomNav = lazy(() =>
  import("@/components/mobile-bottom-nav").then((m) => ({ default: m.MobileBottomNav })),
);
const MascotWidget = lazy(() =>
  import("@/components/mascot/mascot-widget").then((m) => ({ default: m.MascotWidget })),
);


import { supabase } from "@/integrations/supabase/client";

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">

      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl text-primary">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This page doesn't exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-mono uppercase tracking-widest text-primary-foreground hover:opacity-90"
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
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error instanceof Error ? error.message : "Please try again."}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-mono uppercase tracking-widest text-primary-foreground hover:opacity-90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full ring-1 ring-border px-6 py-3 text-sm font-mono uppercase tracking-widest hover:ring-primary"
          >
            Home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Yarn Sisters | Handmade Crochet from Pakistan" },
      {
        name: "description",
        content:
          "Hand-crocheted bags, wearables and home decor made with love in Pakistan. Shop ready-made pieces or commission a custom order.",
      },
      { property: "og:title", content: "Yarn Sisters | Handmade Crochet" },
      {
        property: "og:description",
        content: "Hand-crocheted bags, wearables and home decor. Custom orders welcome.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#e8b8c2" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: faviconUrl, type: "image/jpeg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Caveat:wght@500;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=optional",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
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
  const router = useRouter();

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <RouteProgress />
      <AppLayout />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}


function AppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const hideChrome = pathname === "/auth";
  const [mascotSideOpen, setMascotSideOpen] = useState(false);

  return (
    <div
      className={`min-h-dvh flex flex-col bg-background text-foreground transition-[padding] duration-200 ${
        mascotSideOpen ? "sm:pr-[440px] md:pr-[480px]" : ""
      }`}
    >
      {!hideChrome && <SiteHeader />}
      <main className="flex-1 pb-28 md:pb-8 relative z-[1]">
        <PageTransition>
          <Outlet />
        </PageTransition>
      </main>
      {!hideChrome && (
        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
      )}
      {!hideChrome && (
        <Suspense fallback={null}>
          <MobileBottomNav />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <MascotWidget onSideDockChange={setMascotSideOpen} />
      </Suspense>
    </div>

  );
}
