import { cashier, tillToken } from "../server";

const actions = ["state", "order", "pay", "void", "cancel"];
const known: Record<string, number> = {
  "bill changed": 409,
  "menu changed": 412,
  "too many orders": 429,
  "table closed": 410,
};
const reply = (status: number, body: object = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    Number(request.headers.get("content-length") || Infinity) > 20000
  )
    return reply(400);
  const token = await tillToken();
  if (!token) return reply(401);
  const body = await request.json().catch(() => null);
  if (
    !actions.includes(body?.action) ||
    typeof body.data !== "object" ||
    !body.data
  )
    return reply(400);
  const result = await cashier(token, body.action, body.data);
  if (!result) return reply(503);
  const data = await result.json().catch(() => null);
  if (result.ok && data) return reply(200, data);
  if (result.status === 401 || result.status === 403) return reply(401);
  // 4xx: refused, nothing was written. 503: the outcome is unknown, retry the same request.
  return reply(
    known[data?.message] ??
      (result.status >= 400 && result.status < 500 ? 400 : 503),
  );
}
