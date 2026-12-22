import { NextResponse, type NextRequest } from "next/server";
import { tillCookie, validToken } from "../server";

// The app opens the till with its own credential: no e-mail, no password.
export async function POST(request: NextRequest) {
  const type = request.headers.get("content-type") || "";
  const length = Number(request.headers.get("content-length") || Infinity);
  const token =
    type.startsWith("application/x-www-form-urlencoded") && length <= 256
      ? new URLSearchParams(await request.text()).get("token")
      : null;
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/caisse", "Cache-Control": "no-store" },
  });
  if (validToken(token))
    response.cookies.set(tillCookie, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/caisse",
      maxAge: 400 * 86400,
    });
  return response;
}
