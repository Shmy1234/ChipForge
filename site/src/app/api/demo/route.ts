import { signature, fail, trusted } from "@/server/auth";
import { cookies } from "next/headers";
import { claim, ip } from "@/server/db";
export async function POST(req: Request) {
  if (!trusted(req) || !(await claim("demo" + ip(req.headers), 30)))
    return fail("Try again in a minute.", 429);
  const form = await req.formData();
  const id = String(form.get("id") || "");
  (await cookies()).set("demo", signature(), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.url.startsWith("https:"),
    maxAge: 86400,
  });
  return Response.redirect(
    new URL(/^\d+x\d+-\d+$/.test(id) ? "/app/results/" + id : "/app", req.url),
    303,
  );
}
