import { notFound, redirect } from "next/navigation";
import { current, challenge, auth } from "@/server/auth";
import { demoId, library } from "@/server/runs";
import { remaining } from "@/server/ai";
import { Shell } from "@/components/shell/shell";
import { grid } from "@/grid";
import { headers } from "next/headers";
import { db } from "@/server/db";
import { usage, workspaces } from "@/server/db/schema";
import { eq, like, sum } from "drizzle-orm";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{ copy?: string }>;
}) {
  const u = await current();
  if (!u) redirect("/sign-in");
  const [page = "dashboard", id = "", extra] = (await params).path || [];
  const items = await library(u.id);
  const guest = u.id === demoId;
  if (
    extra ||
    ![
      "dashboard",
      "workbench",
      "designs",
      "results",
      "library",
      "settings",
      "ask",
    ].includes(page)
  )
    notFound();
  if (
    id &&
    (page === "library"
      ? !items.some((i) => i.id === id && !i.run)
      : !["workbench", "designs", "results"].includes(page) ||
        !(
          grid.some((r) => r.id === id) ||
          items.some((i) => i.id === id && i.run)
        ))
  )
    notFound();
  const accounts =
    page === "settings" && !guest
      ? (await auth.api.listUserAccounts({ headers: await headers() })).map(
          (a) => a.providerId,
        )
      : [];
  let admin = "";
  if (
    page === "settings" &&
    !guest &&
    u.emailVerified &&
    u.email === process.env.ADMIN_EMAIL
  ) {
    const [demo] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, demoId));
    const [total] = await db
      .select({ count: sum(usage.count) })
      .from(usage)
      .where(like(usage.id, "ai:%"));
    admin =
      "Last guest reset " +
      demo.reset.toISOString() +
      " · Retained AI requests " +
      (total.count || 0);
  }
  return (
    <Shell
      key={page + id}
      {...{ page, id, items, guest, accounts, admin }}
      email={u.email}
      name={u.name}
      initialLeft={await remaining(u.id)}
      siteKey={guest ? challenge : ""}
      copy={(await searchParams).copy || ""}
    />
  );
}
