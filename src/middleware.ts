import { defineMiddleware } from "astro:middleware";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";

// Exact allowlist: any new route (including under /api/auth/) is protected by default.
const PUBLIC_PATHS = [
  "/auth/signin",
  "/auth/callback",
  "/api/auth/google",
  "/api/auth/signout",
  "/api/auth/signin",
  "/api/auth/signup",
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);

  if (supabase) {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    // A missing session is normal for anonymous requests; anything else (Auth outage, network) is logged.
    if (error && !isAuthSessionMissingError(error)) {
      console.error("supabase.auth.getUser failed", error.name, error.status);
    }
    context.locals.user = user ?? null;
  } else {
    context.locals.user = null;
  }

  const { pathname } = context.url;

  if (context.locals.user) {
    if (pathname === "/auth/signin") {
      return context.redirect("/");
    }
    return next();
  }

  if (isPublic(pathname)) {
    return next();
  }

  if (pathname.startsWith("/api/")) {
    return Response.json({ error: { code: "unauthorized", message: "Wymagane logowanie" } }, { status: 401 });
  }

  return context.redirect("/auth/signin");
});
