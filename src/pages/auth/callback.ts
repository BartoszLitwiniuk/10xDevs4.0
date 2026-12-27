import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { signInErrorPath } from "@/lib/auth-errors";

export const prerender = false;

export const GET: APIRoute = async (context) => {
  const code = context.url.searchParams.get("code");
  const providerError = context.url.searchParams.get("error");

  if (providerError || !code) {
    return context.redirect(signInErrorPath("oauth_failed"));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(signInErrorPath("unavailable"));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return context.redirect(signInErrorPath("oauth_failed"));
  }

  return context.redirect("/");
};
