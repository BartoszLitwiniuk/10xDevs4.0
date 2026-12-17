---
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
---

## Why this stack

Solo developer building a small mobile-first web app in three after-hours weeks (hard deadline 2027-01-10), so the recommended default for a JS/TS web app was accepted: Astro + React + TypeScript + Supabase + Cloudflare. It clears all four agent-friendly gates and ships auth and a PostgreSQL database out of the box, which covers sign-in with an external identity provider (OAuth, e.g. Google) and per-user data isolation. The AI flag is set because plan text is converted into a structured plan by a model call; the edge runtime limits long-running work, so the import (under 60 s per PRD) should be validated on a real plan in the first milestone. Payments, realtime and background jobs are out of scope per the PRD. Deployment stays on the starter's default, Cloudflare Pages, with GitHub Actions and auto-deploy on merge to main. Bootstrapper confidence is first-class, so expect occasional scaffolding hiccups.
