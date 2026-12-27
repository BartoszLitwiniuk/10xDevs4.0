import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { signInErrorPath } from "@/lib/auth-errors";
import { ALLOW_PASSWORD_AUTH } from "astro:env/server";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  // CI/local smoke only: production and previews never set ALLOW_PASSWORD_AUTH.
  if (!ALLOW_PASSWORD_AUTH) {
    return Response.json({ error: { code: "not_found", message: "Nie znaleziono" } }, { status: 404 });
  }

  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(signInErrorPath("unavailable"));
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return context.redirect(signInErrorPath("invalid_credentials"));
  }

  return context.redirect("/");
};
