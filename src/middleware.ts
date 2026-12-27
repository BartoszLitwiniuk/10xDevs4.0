import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";

const PUBLIC_PATHS = ["/auth/signin", "/auth/callback"];
const PUBLIC_PREFIXES = ["/api/auth/"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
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
