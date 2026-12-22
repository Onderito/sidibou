import { NextResponse, type NextRequest } from "next/server";
import { access, readTokens, refresh, tokenCookies } from "./app/manager/session";

// Keeps Manager signed in: a new one-hour access replaces the expired one before the page runs.
export async function proxy(request: NextRequest) {
  const saved = request.cookies.get(refresh)?.value;
  if (!saved || request.cookies.has(access)) return NextResponse.next();
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !apikey) return NextResponse.next();
  const result = await fetch(url + "/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: saved }),
  }).catch(() => null);
  const tokens = result?.ok
    ? readTokens(await result.json().catch(() => null))
    : null;
  if (tokens) {
    const list = tokenCookies(tokens);
    for (const { name, value } of list) request.cookies.set(name, value);
    const response = NextResponse.next({
      request: { headers: request.headers },
    });
    for (const cookie of list) response.cookies.set(cookie);
    return response;
  }
  // Only a clear refusal ends the session. An outage keeps it for the next try.
  if (result && [400, 401, 403].includes(result.status)) {
    request.cookies.set(refresh, "");
    const response = NextResponse.next({
      request: { headers: request.headers },
    });
    response.cookies.set(refresh, "", { path: "/manager", maxAge: 0 });
    return response;
  }
  return NextResponse.next();
}

export const config = { matcher: ["/manager", "/manager/:path*"] };
