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

The hosted database starts empty and uses the default SLA settings. `npm run db:seed` refuses to run against a non-local database (it deletes all tickets) unless you add `-- --force`.

