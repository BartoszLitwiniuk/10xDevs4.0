import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const SIGN_IN_ERROR = "Logowanie przez Google nie powiodło się. Spróbuj ponownie.";

export const POST: APIRoute = async (context) => {
  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Logowanie jest chwilowo niedostępne.")}`);
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${context.url.origin}/auth/callback` },
  });

  if (error || !data.url) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent(SIGN_IN_ERROR)}`);
  }

  return context.redirect(data.url);
};
