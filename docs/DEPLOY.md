# Deploying to Railway


Railway no longer accepts config files for new services, so everything below is set in each service's **Settings** and **Variables** tabs. Leave each service's Root Directory empty so npm workspaces resolve.

Make secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

1. **Project:** railway.com → New Project → Deploy from GitHub repo → `helpdesk-lab`. Railway detects the monorepo and stages two services. Rename them `api` and `web` (click the name in the service panel's header).
2. **Database:** + Add → Database → PostgreSQL.
3. **api service**

   | Setting | Value |
   |---|---|
   | Build command | `npm run build:api` |
   | Pre-deploy command | `npm run db:deploy` |
   | Start command | `npm run start -w @helpdesk-lab/api` |
   | Healthcheck path | `/health` |
   | Variables | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=4100`, `API_TOKEN=<secret>`, `ANTHROPIC_API_KEY=<key>` (optional: turns on the assistant) |
   | Public networking | none: only the web app calls it, over Railway's private network |

4. **web service**

   | Setting | Value |
   |---|---|
   | Build command | `npm run build:web` |
   | Start command | `npm run start -w @helpdesk-lab/web` |
   | Healthcheck path | `/healthz` |
   | Variables | `API_URL=http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}`, `API_TOKEN=${{api.API_TOKEN}}`, `PORT=3000`, `APP_PASSWORD=<your password>`, `SESSION_SECRET=<secret>` |
   | Public networking | Generate Domain. That's the URL you open. |

5. Deploy. Pushes to `main` redeploy both services.

## Public demo

To let anyone open the site without a password, set `PUBLIC_DEMO=1` on **both** services, then load the sample data once (with the password still on, Settings > Load sample data; or before setting the variable).

| Variable | Service | Default | What it does |
|---|---|---|---|
| `PUBLIC_DEMO` | web, api | unset | `1` opens the site (no sign-in), shows a "public demo" note on every page, makes Settings and "Load sample data" read-only, limits the assistant, and reloads the sample data every night. Any other value keeps sign-in on. |
| `DEMO_ASSIST_PER_VISITOR_HOUR` | api | 20 | Assistant requests one visitor may make in any 60 minutes. A demo call uses up to about 5. |
| `DEMO_ASSIST_PER_DAY` | api | 150 | Assistant requests for the whole site per UTC day. `0` turns the assistant off. |
| `DEMO_RESET_HOUR_UTC` | api | 4 | Hour (UTC) of the nightly sample data reload. |

- **Cost:** one assistant request costs about $0.03–0.05 (measured in the eval runs at the default effort), so the default daily cap bounds the API key's spend at about $7 a day. Also set a monthly spend limit for the key's workspace in the Anthropic Console; that is the hard stop if anything here is misconfigured.
- **Visitors** are told apart by a hash of their IP address. Someone determined to get around the per-visitor limit can, by changing address; the daily cap still holds.
- **Limits live in memory** in the API: a redeploy resets the counters. Run a single API instance.
- **To change settings**, remove `PUBLIC_DEMO` from both services (sign-in comes back), change them, and set it again.

The hosted database starts empty and uses the default SLA settings. `npm run db:seed` refuses to run against a non-local database (it deletes all tickets) unless you add `-- --force`.

