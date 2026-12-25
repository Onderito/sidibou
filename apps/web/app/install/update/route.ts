import { apk } from "../apk";
import release from "../release.json";

const headers = { "Cache-Control": "private, no-store" };
const empty = (status: number) => new Response(null, { status, headers });

// Updates for a paired terminal, identified by its own credential.
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") || Infinity) > 512)
    return empty(400);
  const body = await request.json().catch(() => null);
  if (
    !/^[0-9a-f]{72}$/.test(String(body?.token)) ||
    !Number.isInteger(body.code) ||
    !["check", "download"].includes(body.action)
  )
    return empty(400);
  const paired = await fetch(
    process.env.SUPABASE_URL + "/rest/v1/rpc/pair_preview",
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY || "",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_terminal_token: body.token }),
    },
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (paired === null) return empty(503);
  if (paired !== true) return empty(403);
  if (release.code <= body.code) return empty(204);
  if (body.action === "check")
    return new Response(release.version, { headers });
  const data = await apk();
  return data ? new Response(data, { headers }) : empty(503);
}
