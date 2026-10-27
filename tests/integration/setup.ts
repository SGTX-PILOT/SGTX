// Vitest setup — load .env before any test module is imported, so that
// the module-level constants in `@/lib/v1/auth` (SESSION_SECRET,
// REFRESH_SECRET) pick up the same secrets the running dev server uses.
import { config } from "dotenv";
config({ path: ".env" });
