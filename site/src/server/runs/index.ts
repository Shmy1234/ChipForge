import { db } from "../db";
import { items, runs, workspaces, user } from "../db/schema";
import { eq, desc } from "drizzle-orm";
import { examples, title, guest, type Run } from "../../grid";
export const demoId = "chipforge-demo";
export function item(owner: string, run: Run, parent: string | null = null) {
  return { id: crypto.randomUUID(), owner, name: title(run), parent, run };
}
export async function start(owner: string, reset = false) {
  await db.transaction(async (tx) => {
    if (reset) {
      await tx
        .insert(user)
        .values({
          id: demoId,
          email: guest,
          name: "Demo workspace",
          emailVerified: true,
        })
        .onConflictDoNothing();
      await tx.delete(items).where(eq(items.owner, demoId));
      await tx.delete(workspaces).where(eq(workspaces.id, demoId));
    }
    if (
      !(
        await tx
          .insert(workspaces)
          .values({ id: owner })
          .onConflictDoNothing()
          .returning()
      ).length
    )
      return;
    const folder = crypto.randomUUID();
    const data = (await tx.select().from(runs)).map((r) => r.data);
    if (!data.length) throw Error("Seed the simulation grid first");
    await tx.insert(items).values({
      id: folder,
      owner,
      name: reset ? "Design sweep" : "Getting started",
    });
    await tx
      .insert(items)
      .values(
        (reset
          ? data
          : data.filter((r) => examples.some((e) => e.id === r.id))
        ).map((r) => item(owner, r, folder)),
      );
  });
}
export async function library(owner: string) {
  return (
    await db
      .select()
      .from(items)
      .where(eq(items.owner, owner))
      .orderBy(desc(items.updated))
  ).map((r) => ({
    ...r,
    run: r.run && { ...r.run, workload: r.run.workload || "mlp-s" },
    updated: r.updated.toISOString(),
  }));
}
