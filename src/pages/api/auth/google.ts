import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { signInErrorPath } from "@/lib/auth-errors";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(signInErrorPath("unavailable"));
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${context.url.origin}/auth/callback` },
  });

  if (error || !data.url) {
    return context.redirect(signInErrorPath("oauth_failed"));
  }

  return context.redirect(data.url);
};
