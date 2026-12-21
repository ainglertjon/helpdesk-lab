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

Set `PUBLIC_DEMO` on the api service first; when turning the demo off, remove it from web first. In the demo the web app sends `x-public-demo: 1` on every API call, and an API that isn't in demo mode answers every such call with 503 ("set PUBLIC_DEMO=1 on the api service"), so a half-configured pair shows errors (and `/healthz?deep=1` fails) instead of an open site with an unlimited API.

| Variable | Service | Default | What it does |
|---|---|---|---|
| `PUBLIC_DEMO` | web, api | unset | `1` opens the site (no sign-in), shows a "public demo" note on every page, makes Settings and "Load sample data" read-only, limits the assistant, and reloads the sample data every night. Any other value keeps sign-in on. |
| `DEMO_ASSIST_PER_VISITOR_HOUR` | api | 20 | Assistant requests one visitor may make in any 60 minutes. A demo call uses up to about 5. |
| `DEMO_ASSIST_PER_DAY` | api | 150 | Assistant requests for the whole site per UTC day. `0` turns the assistant off. |
| `DEMO_WRITES_PER_VISITOR_HOUR` | api | 120 | Other changes (every request but GET, HEAD and OPTIONS, except the two assistant routes, which count only against the assistant limits) one visitor may make in any 60 minutes. |
| `DEMO_WRITES_PER_DAY` | api | 3000 | Other changes for the whole site per UTC day. `0` makes the demo read-only. |
| `DEMO_RESET_HOUR_UTC` | api | 4 | Hour (UTC) of the nightly sample data reload. |

- **Cost:** a typical assistant request costs about $0.03–0.05 (measured in the eval runs). The demo bounds the worst case per request: the ticket assistant runs at most 6 turns of at most 8,000 output tokens, and the call assistant analyzes at most 60 lines / 20,000 characters (longer calls get 400 and cost nothing). At $4 per million input and $20 per million output tokens, that is about $1.70 for a ticket-assistant request (6 × 8,000 output tokens = $0.96, plus input of ~10k fixed tokens per turn with the history resent: 10k + 18k + … + 50k = 180k tokens = $0.72) and about $0.21 for a call-assistant request (≤ 8,000 output tokens = $0.16, plus ~8k fixed + ~5k transcript input tokens = $0.05). The daily cap bounds the number of requests, not their size, so the worst-case daily spend is 150 × $1.70 ≈ $250. The real cost bound is the monthly spend limit for the key's workspace in the Anthropic Console: set one.
- **Writes:** besides settings being read-only, every change (ticket actions, new tickets, accounts, work orders…) counts against the write limits above (429 when used up), reply, note and workaround text is at most 10,000 characters, and request bodies at most 64 kb. Someone rotating addresses can use up the day's write cap, which freezes edits for everyone until midnight UTC; the nightly reload then removes what they wrote.
- **Visitors** are told apart by a pseudonymous id, a hash of their IP address as the proxy reports it (`X-Real-IP`, else the last `X-Forwarded-For` entry); the API never receives the address itself. The per-visitor limits are only as good as those headers, and someone determined can get around them by changing address. The daily caps are the hard bound on request counts.
- **Limits live in memory** in the API: a redeploy resets the counters. Run a single API instance. Avoid redeploying at the reset hour; a redeploy also resets the counters.
- **Shared data:** notes visitors write are visible to the assistant on other visitors' requests. Its proposals are always reviewed by a person before anything is applied, and the data resets nightly.
- **To change settings**, remove `PUBLIC_DEMO` from both services (sign-in comes back), change them, and set it again.

The hosted database starts empty and uses the default SLA settings. `npm run db:seed` refuses to run against a non-local database (it deletes all tickets) unless you add `-- --force`.

