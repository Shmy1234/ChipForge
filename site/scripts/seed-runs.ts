import { db } from "../src/server/db";
import { runs } from "../src/server/db/schema";
import { start, demoId } from "../src/server/runs";
import { grid } from "../src/grid";
import { sql } from "drizzle-orm";
async function seed() {
  await db
    .insert(runs)
    .values(grid.map((data) => ({ id: data.id, data })))
    .onConflictDoUpdate({ target: runs.id, set: { data: sql`excluded.data` } });
  await start(demoId, true);
}
seed().then(() => process.exit(0));
