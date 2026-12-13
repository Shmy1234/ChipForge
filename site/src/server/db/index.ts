import { drizzle } from "drizzle-orm/postgres-js";
import { drizzle as serverless } from "drizzle-orm/neon-serverless";
import postgres from "postgres";
import { Pool } from "@neondatabase/serverless";
import { sql, lt } from "drizzle-orm";
import { usage } from "./schema";
import { createHash } from "node:crypto";
const url = process.env.DATABASE_URL!;
export const db = /\.neon\.tech/.test(url)
  ? (serverless(new Pool({ connectionString: url })) as unknown as ReturnType<
      typeof drizzle
    >)
  : drizzle(postgres(url, { max: 3, idle_timeout: 5 }));
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function claim(key: string, limit: number, seconds = 60) {
  const window = Math.floor(Date.now() / 1000 / seconds);
  return (
    (
      await db
        .insert(usage)
        .values({
          id: key + ":" + window,
          expires: new Date((window + 1) * seconds * 1000),
        })
        .onConflictDoUpdate({
          target: usage.id,
          set: { count: sql`${usage.count}+1` },
          setWhere: lt(usage.count, limit),
        })
        .returning()
    ).length > 0
  );
}
export function ip(h: Headers) {
  return digest(
    h.get("x-vercel-forwarded-for")?.split(",")[0] ||
      h.get("x-real-ip") ||
      "local",
  );
}
