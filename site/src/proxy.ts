import { NextResponse, type NextRequest } from "next/server";
export function proxy(req: NextRequest) {
  const signed = req.cookies
    .getAll()
    .some((c) => c.name.endsWith("session_token") || c.name === "demo");
  return signed
    ? NextResponse.next()
    : NextResponse.redirect(new URL("/sign-in", req.url));
}
export const config = { matcher: ["/app", "/app/:path*"] };
