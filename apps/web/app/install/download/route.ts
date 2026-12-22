import { NextRequest, NextResponse } from "next/server";
import { authorized, permit } from "../access";
import { apk } from "../apk";
import release from "../release.json";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};
function redirect(location: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: location },
  });
}

// Android download managers expect a GET. Keep both credentials out of URLs.
export async function POST(request: NextRequest) {
  if (
    !request.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded") ||
    Number(request.headers.get("content-length") || Infinity) > 256
  )
    return redirect("/install?error=code");
  const code = new URLSearchParams(await request.text()).get("code") || "";
  const ticket = permit(code);
  if (!ticket) return redirect("/install?error=code");
  const response = redirect("/install/download");
  response.cookies.set("sb_apk", ticket, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/install/download",
    maxAge: 120,
  });
  return response;
}
export async function GET(request: NextRequest) {
  if (!authorized(request.cookies.get("sb_apk")?.value || ""))
    return redirect("/install?error=code");
  const data = await apk();
  if (!data) return redirect("/install?error=file");
  return new Response(data, {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="' + release.file + '"',
      "Content-Length": String(data.byteLength),
    },
  });
}
