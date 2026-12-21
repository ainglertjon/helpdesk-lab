// Entry point. The routes live in app.ts so integration tests can start the app on a random port.
import { app } from "./app.js";
import { prisma } from "./db.js";
import { demoLimits, msUntilReset, publicDemo } from "./demo.js";
import { loadSampleData } from "./sample-data.js";

// Hosts like Railway set PORT; locally API_PORT (from .env) or 4100.
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4100);
app.listen(port, () => console.log(`API listening on port ${port}`));

// Public demo: reload the sample data every night, so whatever visitors changed is gone the next morning.
if (publicDemo()) {
  const { resetHourUtc, perVisitorPerHour, perDay, writesPerVisitorPerHour, writesPerDay } = demoLimits();
  console.log(`Public demo: settings read-only; assistant ${perVisitorPerHour}/hour per visitor, ${perDay}/day; other writes ${writesPerVisitorPerHour}/hour per visitor, ${writesPerDay}/day; sample data reloaded daily at ${resetHourUtc}:00 UTC`);
  // `from` is a minute ahead after a reset, so a timer that fires a little early can't run the reset twice.
  const schedule = (from: Date) => {
    setTimeout(async () => {
      try {
        console.log(`Public demo nightly reset: ${await loadSampleData(prisma)}`);
      } catch (e) {
        console.error("Public demo nightly reset failed", e);
      }
      schedule(new Date(Date.now() + 60_000));
    }, msUntilReset(from, resetHourUtc) + (from.getTime() - Date.now()));
  };
  schedule(new Date());
}
