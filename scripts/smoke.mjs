// Smoke test: proves the built app, the Vercel adapter and the Supabase auth flow still work together.
// Covers the access rules (public allowlist, anonymous page -> /auth/signin, anonymous /api/* -> 401),
// the Google sign-in start (302 to the Supabase authorize URL), a signed-in path through the
// password API, which is kept for CI/local only (the UI is Google-only), the deterministic paths of
// plan import (empty text -> 400 before any model call, so no OpenAI key is needed; /plans/new access),
// and plan deletion (own plan with its cascade, other user's plan, invalid id).
// Zero dependencies on purpose. Run against a live server and local Supabase:
// BASE_URL=http://localhost:4321 npm run smoke

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const { SUPABASE_URL, SUPABASE_KEY } = process.env;

// The script creates accounts and plans, so refuse to run against anything but a local Supabase.
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Smoke test needs SUPABASE_URL and SUPABASE_KEY (set them in .env).");
  process.exit(1);
}
const isLocal = (url) => URL.canParse(url) && ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
if (!isLocal(SUPABASE_URL) || !isLocal(BASE_URL)) {
  console.error("Smoke test runs only locally: SUPABASE_URL and BASE_URL must point to localhost or 127.0.0.1.");
  process.exit(1);
}

const runId = Date.now();
const email = `smoke-${runId}@example.com`;
const otherEmail = `smoke-other-${runId}@example.com`;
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

// Calls Supabase directly, bypassing the app and its cookies; throws on any non-2xx answer.
async function supabaseRequest(path, { token, json } = {}) {
  const response = await fetch(new URL(path, SUPABASE_URL), {
    method: json ? "POST" : "GET",
    headers: {
      apikey: SUPABASE_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    body: json ? JSON.stringify(json) : undefined,
  });
  if (!response.ok) {
    throw new Error(`Supabase ${path.split("?")[0]} answered ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

async function getAccessToken(credentials) {
  const session = await supabaseRequest("/auth/v1/token?grant_type=password", { json: credentials });
  return session.access_token;
}

const TEST_PLAN_DAYS = [
  {
    name: "Smoke A",
    exercises: [
      { name: "Smoke przysiad", target_sets: [{ reps: 12 }, { reps: 10 }], note: null },
      { name: "Smoke wiosłowanie", target_sets: [{ reps: null }], note: "blisko upadku" },
    ],
  },
  { name: "Smoke B", exercises: [{ name: "Smoke wyciskanie", target_sets: [{ reps: 8 }], note: null }] },
];

// Creates a plan for an existing account through create_plan, without the app or OpenAI.
// Returns { id, days: [{ id, exercises: [{ id }] }] }, days and exercises ordered by position.
async function createPlan(credentials) {
  const token = await getAccessToken(credentials);
  const id = await supabaseRequest("/rest/v1/rpc/create_plan", {
    token,
    json: { p_days: TEST_PLAN_DAYS, p_unrecognized: [] },
  });
  const rows = await supabaseRequest(
    `/rest/v1/plan_days?plan_id=eq.${id}&select=id,plan_exercises(id)&order=position&plan_exercises.order=position`,
    { token },
  );
  const days = rows.map((day) => ({
    id: day.id,
    exercises: day.plan_exercises.map((exercise) => ({ id: exercise.id })),
  }));
  // Without this check a plan saved without children would make the cascade step pass for no reason.
  const shape = (list) => list.map((day) => day.exercises.length).join();
  if (shape(days) !== shape(TEST_PLAN_DAYS)) throw new Error("create_plan did not save all test days and exercises");
  return { id, days };
}

// Counts the rows with the given ids that the account can still read.
async function countRows(credentials, table, ids) {
  const token = await getAccessToken(credentials);
  const rows = await supabaseRequest(`/rest/v1/${table}?id=in.(${ids.join()})&select=id`, { token });
  return rows.length;
}

const account = { email, password };
const otherAccount = { email: otherEmail, password };
const UNKNOWN_PLAN_ID = "00000000-0000-4000-8000-000000000000";
// Set by the "plan created..." steps below.
let plan;
let otherPlan;

const deletePlan = (id) => request(`/api/plans/${id}`, { method: "DELETE" });

// Each step: [name, run, expected]; expected may be a function when it depends on earlier steps.
// expected: status, plus optional location (prefix), locationExact (whole value), locationIncludes (substring)
// errorCode (the `error.code` of a JSON error body), bodyIncludes (substring of a non-JSON body)
// or rows (number of rows read directly from Supabase; such steps have no HTTP status)
const steps = [
  ["signin page renders", () => request("/auth/signin"), { status: 200 }],
  ["home redirects anonymous user", () => request("/"), { status: 302, location: "/auth/signin" }],
  ["api rejects anonymous user", () => request("/api/does-not-exist"), { status: 401 }],
  ["plan delete rejects anonymous user", () => deletePlan(UNKNOWN_PLAN_ID), { status: 401, errorCode: "unauthorized" }],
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
  [
    "plan created in Supabase is listed on home",
    async () => {
      plan = await createPlan(account);
      return request("/");
    },
    () => ({ status: 200, bodyIncludes: `/plans/${plan.id}` }),
  ],
  ["plan delete rejects invalid id", () => deletePlan("not-a-uuid"), { status: 400, errorCode: "validation_error" }],
  [
    "plan delete hides another user's plan",
    async () => {
      await supabaseRequest("/auth/v1/signup", { json: otherAccount });
      otherPlan = await createPlan(otherAccount);
      return deletePlan(otherPlan.id);
    },
    { status: 404, errorCode: "plan_not_found" },
  ],
  [
    "another user's plan is still there",
    async () => ({ rows: await countRows(otherAccount, "plans", [otherPlan.id]) }),
    { rows: 1 },
  ],
  ["plan delete removes own plan", () => deletePlan(plan.id), { status: 204 }],
  ["home is empty after plan delete", () => request("/"), { status: 200, bodyIncludes: "Nie masz jeszcze planu" }],
  [
    "plan delete removes days",
    async () => ({
      rows: await countRows(
        account,
        "plan_days",
        plan.days.map((day) => day.id),
      ),
    }),
    { rows: 0 },
  ],
  [
    "plan delete removes exercises",
    async () => ({
      rows: await countRows(
        account,
        "plan_exercises",
        plan.days.flatMap((day) => day.exercises.map((exercise) => exercise.id)),
      ),
    }),
    { rows: 0 },
  ],
  ["repeated plan delete finds nothing", () => deletePlan(plan.id), { status: 404, errorCode: "plan_not_found" }],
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
  if (actual.rows !== expected.rows) return false;
  if (expected.location !== undefined && !actual.location.startsWith(expected.location)) return false;
  if (expected.locationExact !== undefined && actual.location !== expected.locationExact) return false;
  if (expected.locationIncludes !== undefined && !actual.location.includes(expected.locationIncludes)) return false;
  if (expected.errorCode !== undefined && actual.errorCode !== expected.errorCode) return false;
  if (expected.bodyIncludes !== undefined && !actual.body.includes(expected.bodyIncludes)) return false;
  return true;
}

let failed = 0;
for (const [name, run, expectation] of steps) {
  const actual = await run();
  const expected = typeof expectation === "function" ? expectation() : expectation;
  const ok = matches(actual, expected);
  const outcome = actual.status ?? `${actual.rows} row(s)`;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${outcome} ${actual.location || actual.errorCode || ""}`);
  if (!ok) {
    failed++;
    const where =
      expected.locationExact ??
      expected.location ??
      expected.locationIncludes ??
      expected.errorCode ??
      expected.bodyIncludes ??
      "";
    console.log(`      expected ${expected.status ?? `${expected.rows} row(s)`} ${where}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
