// Entry point. The routes live in app.ts so integration tests can start the app on a random port.
import { app } from "./app.js";

// Hosts like Railway set PORT; locally API_PORT (from .env) or 4100.
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4100);
app.listen(port, () => console.log(`API listening on port ${port}`));
