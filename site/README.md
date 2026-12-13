# ChipForge site

Use Node 24+, npm and PostgreSQL. Copy [.env.example](.env.example) to .env, set DATABASE_URL for chipforge_dev and generate a unique BETTER_AUTH_SECRET. Use BETTER_AUTH_URL=http://localhost:3169 locally. Install with npm ci, then run npm run migrate and npm run seed. Start with npm run dev -- -p 3169. The app uses Neon for neon.tech hosts and the local postgres driver otherwise.

Regenerate data from the repo root with the installed Python package and python desktop/engine.py seed. Each JSON row is a synthetic workload from the Python engine. Desktop imports are user-supplied simulation records, never hardware measurements. Production publication uses the CHIPFORGE_DATABASE_URL repository secret on main. Keep preview databases isolated. Configure CRON_SECRET for the nightly guest reset. ADMIN_EMAIL enables the guest reset and usage summary for a verified account. Set RESEND_FROM to a verified sender when enabling verification emails.

Run npm run lint, npm run types, npm test, npm run build and npm run e2e with Chrome installed. Use an isolated, freshly migrated test database with GUEST_DAILY_AI_LIMIT=2, no external integrations and no running server. The tests create accounts, consume the demo quota and refresh screenshots. Run node scripts/audit.mjs after creating ../artifacts. Production defaults to 50 guest requests. See [flows](docs/flows.md).

The workbench uses self-hosted Space Grotesk, Inter and IBM Plex Mono under the SIL Open Font License. Fontsource packages include the licenses.
