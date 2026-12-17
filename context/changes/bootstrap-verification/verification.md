---
bootstrapped_at: 2026-12-17T21:43:44Z
starter_id: 10x-astro-starter
starter_name: "10x Astro Starter (Astro + Supabase + Cloudflare)"
project_name: bartbell
language_family: js
package_manager: npm
cwd_strategy: git-clone
bootstrapper_confidence: first-class
phase_3_status: ok
audit_command: "npm audit --json"
---

# Bootstrap verification — bartbell

## Hand-off

```yaml
starter_id: 10x-astro-starter
package_manager: npm
project_name: bartbell
hints:
  language_family: js
  team_size: solo
  deployment_target: cloudflare-pages
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: first-class
  path_taken: standard
  quality_override: false
  self_check_answers: null
  has_auth: true
  has_payments: false
  has_realtime: false
  has_ai: true
  has_background_jobs: false
```

**Why this stack**: Solo developer building a small mobile-first web app in three after-hours weeks (hard deadline 2027-01-10), so the recommended default for a JS/TS web app was accepted: Astro + React + TypeScript + Supabase + Cloudflare. It clears all four agent-friendly gates and ships auth and a PostgreSQL database out of the box, which covers sign-in with an external identity provider (OAuth, e.g. Google) and per-user data isolation. The AI flag is set because plan text is converted into a structured plan by a model call; the edge runtime limits long-running work, so the import (under 60 s per PRD) should be validated on a real plan in the first milestone. Payments, realtime and background jobs are out of scope per the PRD. Deployment stays on the starter's default, Cloudflare Pages, with GitHub Actions and auto-deploy on merge to main. Bootstrapper confidence is first-class, so expect occasional scaffolding hiccups.

## Pre-scaffold verification

| Signal             | Value                                       | Severity | Notes                                                        |
| ------------------ | ------------------------------------------- | -------- | ------------------------------------------------------------ |
| npm package        | not run                                     | n/a      | cmd_template starts with `git clone`; no create-* package     |
| GitHub repo        | not run                                     | n/a      | `gh api` failed: Bad credentials (HTTP 401)                  |
| Local toolchain    | node v20.18.2, npm 10.8.2                   | warn     | card expects node 22 (`.nvmrc`); npm install reported EBADENGINE warnings (e.g. packages requiring node >=22.0.0 / ^20.19.0) |

## Scaffold log

**Resolved invocation**: `git clone https://github.com/przeprogramowani/10x-astro-starter .bootstrap-scaffold && cd .bootstrap-scaffold && npm install`
**Strategy**: git-clone
**Exit code**: 0
**Files moved**: 20 top-level entries (incl. node_modules)
**Conflicts (.scaffold siblings)**: CLAUDE.md.scaffold, README.md.scaffold
**.gitignore handling**: moved silently (absent in cwd)
**.bootstrap-scaffold cleanup**: deleted (upstream `.git/` removed before move-up)

```
moved: .env.example
moved: .github
moved: .gitignore
moved: .husky
moved: .nvmrc
moved: .prettierrc.json
moved: .vscode
moved: AGENTS.md
conflict -> CLAUDE.md.scaffold
conflict -> README.md.scaffold
moved: astro.config.mjs
moved: components.json
moved: eslint.config.js
moved: node_modules
moved: package-lock.json
moved: package.json
moved: public
moved: scripts
moved: src
moved: supabase
moved: tsconfig.json
moved: wrangler.jsonc
```

## Post-scaffold audit

**Tool**: npm audit --json (exit 1 — informational)
**Summary**: 2 CRITICAL, 4 HIGH, 14 MODERATE, 0 LOW
**Direct vs transitive**: 0/1/3/0 direct of total 2/4/14/0

#### CRITICAL findings

- **cross-spawn** (transitive; range 7.0.0 - 7.1.0) — cross-spawn: Command injection on Windows when spawning batch files (GHSA-ghv9-86vm-4v8m, affected >=7.0.0 <7.1.0); cross-spawn: Argument injection on Windows via backslashes before a double quote (GHSA-m6qr-m48x-3xhh, affected >=7.0.4 <7.1.0); cross-spawn: Command injection on Windows when the command is not a plain program name or path (GHSA-w3gc-668g-rf8f, affected >=7.0.0 <7.1.1). Fix available: yes
- **vite** (transitive; range 8.3.0 - 8.3.6) — Vite: Network-exposed development server permits remote code execution (GHSA-p4f5-76q4-ffq7, affected >=8.3.0 <8.3.7). Fix available: yes

#### HIGH findings

- **@cloudflare/vite-plugin** (transitive; range <=0.0.0-fff677e35 || 0.0.7 - 1.72.0 || 2.0.0-beta.sha-238e489d5 - 2.0.0-rc.10) — via miniflare; via wrangler; via ws. Fix available: yes
- **miniflare** (transitive; range <=0.0.0-fff677e35 || 3.20250204.0 - 5.20261129.0-beta) — via ws. Fix available: yes
- **wrangler** (direct; range <=0.0.0-kickoff-demo || 3.108.0 - 4.170.0) — via miniflare. Fix available: yes
- **ws** (transitive; range 8.0.0 - 8.22.2) — ws: Memory exhaustion DoS via unbounded automatic pong responses (GHSA-37g9-w4hg-h9qr, affected >=8.0.0 <8.23.0). Fix available: yes

#### MODERATE findings

- **@eslint/config-array** (transitive; range 0.23.0 - 0.23.5) — via minimatch. Fix available: yes
- **@typescript-eslint/eslint-plugin** (transitive; range 6.16.0 - 8.72.2) — via @typescript-eslint/type-utils; via @typescript-eslint/utils. Fix available: yes
- **@typescript-eslint/parser** (transitive; range 6.16.0 - 8.72.2) — via @typescript-eslint/typescript-estree. Fix available: yes
- **@typescript-eslint/type-utils** (transitive; range 6.16.0 - 8.72.2) — via @typescript-eslint/typescript-estree; via @typescript-eslint/utils. Fix available: yes
- **@typescript-eslint/typescript-estree** (transitive; range 6.16.0 - 8.72.2) — via minimatch. Fix available: yes
- **@typescript-eslint/utils** (transitive; range 6.16.0 - 8.72.2) — via @typescript-eslint/typescript-estree. Fix available: yes
- **astro** (direct; range *) — Astro: XSS via attribute injection in dynamic tag names (GHSA-mh32-jxcr-mh9f, affected <=7.4.4); Astro: Image endpoint in @astrojs/node can read files from a case-variant sibling of the output directory on case-sensitive filesystems (GHSA-r3h5-4585-7x3w, affected >=5.14.3 <=7.4.6); via svgo. Fix available: yes
- **css-select** (transitive; range 2.1.0 - 6.0.0) — via css-what. Fix available: yes
- **css-what** (transitive; range 2.0.0 - 8.0.0) — css-what accepts and re-emits raw CSS structural delimiters in selectors (scope-escape / CSS injection in consumers) (GHSA-4x64-245j-54h4, affected >=3.0.0 <8.1.0); css-what: Deeply nested selectors overflow the parser call stack (GHSA-2xp8-p559-r942, affected >=2.0.0 <8.1.0); css-what: Serializing deeply nested selector ASTs exhausts the call stack (GHSA-9j36-46c5-8qff, affected >=3.0.0 <8.1.0). Fix available: yes
- **eslint** (direct; range 10.0.0-alpha.0 - 10.14.0) — via minimatch. Fix available: yes
- **minimatch** (transitive; range 7.0.0 - 11.0.7) — minimatch has potential denial of service via globparts amplification (GHSA-g3hv-75wg-m249, affected >=7.0.0 <11.0.1); minimatch: minimatch.escape() output matches more or less than the literal input (GHSA-c859-jr93-m5j4, affected >=7.4.0 <=11.0.7). Fix available: yes
- **semver** (transitive; range 6.0.0 - 6.3.1 || 7.0.0 - 7.8.5) — node-semver has Regular Expression Denial of Service (ReDoS) in range parsing (GHSA-rfgr-cjwv-66j6, affected >=7.0.0 <7.8.6); node-semver has Regular Expression Denial of Service (ReDoS) in range parsing (GHSA-rfgr-cjwv-66j6, affected >=6.0.0 <6.3.2). Fix available: yes
- **svgo** (transitive; range >=2.0.0) — via css-select; via css-what. Fix available: yes
- **typescript-eslint** (direct; range <=8.72.2) — via @typescript-eslint/eslint-plugin; via @typescript-eslint/parser; via @typescript-eslint/typescript-estree; via @typescript-eslint/utils. Fix available: yes

#### LOW / INFO findings

none

## Hints recorded but not acted on

| Hint                       | Value                |
| -------------------------- | -------------------- |
| bootstrapper_confidence    | first-class          |
| quality_override           | false                |
| path_taken                 | standard             |
| self_check_answers         | null                 |
| team_size                  | solo                 |
| deployment_target          | cloudflare-pages     |
| ci_provider                | github-actions       |
| ci_default_flow            | auto-deploy-on-merge |
| has_auth                   | true                 |
| has_payments               | false                |
| has_realtime               | false                |
| has_ai                     | true                 |
| has_background_jobs        | false                |

## Next steps

Next: a future skill will set up agent context (CLAUDE.md, AGENTS.md). For now, your project is scaffolded and verified — happy hacking.

Useful manual steps in the meantime:
- `git init` (if you have not already) to start your own repo history.
- Review any `.scaffold` siblings the conflict policy created and decide which version of each file to keep.
- Address audit findings per your project's risk tolerance — the full breakdown is in this log.
