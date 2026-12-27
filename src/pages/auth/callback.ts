import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const SIGN_IN_ERROR = "Logowanie przez Google nie powiodło się. Spróbuj ponownie.";
const failure = `/auth/signin?error=${encodeURIComponent(SIGN_IN_ERROR)}`;

export const GET: APIRoute = async (context) => {
  const code = context.url.searchParams.get("code");
  const providerError = context.url.searchParams.get("error");

  if (providerError || !code) {
    return context.redirect(failure);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Logowanie jest chwilowo niedostępne.")}`);
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return context.redirect(failure);
  }

  return context.redirect("/");
};
