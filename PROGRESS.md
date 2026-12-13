# ChipForge progress

## Current state, 13 December 2026

- Branch `redesign/site` adds the Next.js 16 companion site (`site/`) with falling-snow drafting scenery, Better Auth + Drizzle/Postgres persistence, 48 real simulator runs (`site/data/runs/grid.json`), Workbench/Designs/Results/Library/Download/Ask routes, and a Tauri desktop app (`desktop/`) sharing the workbench UI with a PyInstaller Python engine sidecar and one-time device-code pairing.
- Local gates are green: `./verify --fast`, `eslint`, `tsc`, Vitest, Vite desktop bundle, `next build`, `cargo check`, Playwright + axe (light/dark, desktop/phone), and Lighthouse (100 performance, 100 accessibility, 0.8s LCP, 0 CLS).
- Screenshots are saved in `site/docs/screenshots/` and hero evidence captures in `site/public/brand/`.

## Next

- Owner review of the draft PR (`protected-change` label for lockfiles, manifests and `.github/workflows/site.yml`), production secrets (`CHIPFORGE_DATABASE_URL`, `BETTER_AUTH_SECRET`, `OPENAI_API_KEY`, optional OAuth/Resend/Turnstile/Cron), and release packaging.
