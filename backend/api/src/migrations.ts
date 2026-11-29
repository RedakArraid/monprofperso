import path from "path";
import type { Pool } from "pg";
import { pool } from "./db";
import { isDemoMode } from "./auth";

/** One connection carries the explicit fixture flag through every migration. */
export async function applyMigrations(database: Pick<Pool, "connect"> = pool): Promise<void> {
  const { runner: migrate } = await import("node-pg-migrate");
  const client = await database.connect();
  try {
    await client.query("SELECT set_config('mpp.demo_seed',$1,false)", [String(isDemoMode())]);
    const applied = await migrate({
      dbClient: client,
      dir: path.join(__dirname, "..", "migrations"),
      direction: "up", migrationsTable: "pgmigrations", singleTransaction: false,
    });
    console.log(applied.length ? `${applied.length} migration(s) appliquée(s).` : "Base à jour.");
  } finally {
    await client.query("RESET mpp.demo_seed").catch(() => {});
    client.release();
  }
}
