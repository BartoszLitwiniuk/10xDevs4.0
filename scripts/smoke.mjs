// Smoke test: proves the built app, the Vercel adapter and the Supabase auth flow still work together.
// Covers the access rules (public allowlist, anonymous page -> /auth/signin, anonymous /api/* -> 401),
// the Google sign-in start (302 to the Supabase authorize URL), a signed-in path through the
// password API, which is kept for CI/local only (the UI is Google-only), and the deterministic paths of
// plan import (empty text -> 400 before any model call, so no OpenAI key is needed; /plans/new access).
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const email = `smoke-${Date.now()}@example.com`;
const password = "Smoke-Test-Passw0rd!";
const jar = new Map();

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

async function request(path, { method = "GET", form, json } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: BASE_URL,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : json ? JSON.stringify(json) : undefined,
  });
  storeCookies(response);
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const errorCode = isJson ? (await response.json())?.error?.code : undefined;
  const body = isJson ? "" : await response.text();
  // Locations may be absolute (http://localhost:4321/auth/signin) or relative; compare same-origin ones as paths.
  let location = response.headers.get("location") ?? "";
  if (location.startsWith(BASE_URL)) location = location.slice(BASE_URL.length) || "/";
  return { status: response.status, location, errorCode, body };
}

// expected: status, plus optional location (prefix), locationExact (whole value), locationIncludes (substring)
// errorCode (the `error.code` of a JSON error body) or bodyIncludes (substring of a non-JSON body)
const steps = [
  ["signin page renders", () => request("/auth/signin"), { status: 200 }],
  ["home redirects anonymous user", () => request("/"), { status: 302, location: "/auth/signin" }],
  ["api rejects anonymous user", () => request("/api/does-not-exist"), { status: 401 }],
  ["new plan page redirects anonymous user", () => request("/plans/new"), { status: 302, location: "/auth/signin" }],
  [
    "google sign-in redirects to Supabase",
    () => request("/api/auth/google", { method: "POST" }),
    { status: 302, locationIncludes: "/auth/v1/authorize?provider=google" },
  ],
  [
    "signup creates account",
    () => request("/api/auth/signup", { method: "POST", form: { email, password } }),
    { status: 302, locationExact: "/auth/signin" },
  ],
  [
    "signin rejects wrong password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password: "wrong" } }),
    { status: 302, location: "/auth/signin?error=" },
  ],
  [
    "signin accepts correct password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password } }),
    { status: 302, locationExact: "/" },
  ],
  // `/` answers 200 even when the plans query fails, so the empty state of a fresh account proves the query worked.
  ["home renders for signed-in user", () => request("/"), { status: 200, bodyIncludes: "Nie masz jeszcze planu" }],
  [
    "plan import rejects empty text",
    () => request("/api/plans/import", { method: "POST", json: { text: "   " } }),
    { status: 400, errorCode: "validation_error" },
  ],
  ["new plan page renders for signed-in user", () => request("/plans/new"), { status: 200 }],
  ["signin page redirects signed-in user", () => request("/auth/signin"), { status: 302, locationExact: "/" }],
  [
    "signout clears session",
    () => request("/api/auth/signout", { method: "POST" }),
    { status: 302, locationExact: "/auth/signin" },
  ],
  ["home redirects after signout", () => request("/"), { status: 302, location: "/auth/signin" }],
];

function matches(actual, expected) {
  if (actual.status !== expected.status) return false;
  if (expected.location !== undefined && !actual.location.startsWith(expected.location)) return false;
  if (expected.locationExact !== undefined && actual.location !== expected.locationExact) return false;
  if (expected.locationIncludes !== undefined && !actual.location.includes(expected.locationIncludes)) return false;
  if (expected.errorCode !== undefined && actual.errorCode !== expected.errorCode) return false;
  if (expected.bodyIncludes !== undefined && !actual.body.includes(expected.bodyIncludes)) return false;
  return true;
}

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  const ok = matches(actual, expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location || actual.errorCode || ""}`);
  if (!ok) {
    failed++;
    const where =
      expected.locationExact ??
      expected.location ??
      expected.locationIncludes ??
      expected.errorCode ??
      expected.bodyIncludes ??
      "";
    console.log(`      expected ${expected.status} ${where}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
