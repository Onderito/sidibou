import { parseLine, validLine } from "../../options";
import menu from "../../menu.json";

const prices = new Map(
  menu.flatMap((section) =>
    section.items.map((item) => [item.id, item.price] as const),
  ),
);
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const fail = (status: number) => Response.json({ error: true }, { status });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))
    return fail(503);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return fail(415);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || !uuid.test(body.token))
    return fail(400);
  const lookup = body.action === "table";
  const args: Record<string, unknown> = { p_token: body.token };
  let custom = false;
  if (!lookup) {
    if (
      body.action !== "order" ||
      typeof body.id !== "string" ||
      !uuid.test(body.id) ||
      typeof body.note !== "string" ||
      body.note.length > 200 ||
      !body.cart ||
      typeof body.cart !== "object" ||
      Array.isArray(body.cart)
    )
      return fail(400);
    const cart = Object.entries(body.cart);
    if (
      !cart.length ||
      cart.length > 31 ||
      cart.some(
        ([id, n]) =>
          !validLine(id) ||
          !prices.has(parseLine(id).id) ||
          typeof n !== "number" ||
          !Number.isInteger(n) ||
          n < 1 ||
          n > 20,
      )
    )
      return fail(400);
    custom = cart.some(([key]) => key.includes(":"));
    if (
      (custom || body.prices !== undefined) &&
      cart.some(
        ([id]) =>
          !Number.isInteger(body.prices?.[id]) ||
          body.prices[id] < 1 ||
          body.prices[id] > 100149,
      )
    )
      return fail(400);
    args.p_request = body.id;
    args.p_cart = cart.map(([key, quantity]) => {
      const { id: item_id, codes } = parseLine(key);
      return {
        item_id,
        quantity,
        price: body.prices?.[key] ?? prices.get(item_id),
        ...(custom ? { options: codes } : {}),
      };
    });
    args.p_note = body.note;
  }
  try {
    const response = await fetch(
      url +
        "/rest/v1/rpc/" +
        (lookup
          ? "menu_table"
          : custom
            ? "place_custom_order"
            : "place_menu_order"),
      {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) {
      const error = await response.json();
      if (error.code === "P0002") return fail(404);
      if (error.message === "too many orders") return fail(429);
      if (error.message === "menu changed") return fail(409);
      return fail(503);
    }
    const value = await response.json();
    if (lookup) {
      if (typeof value !== "string") return fail(404);
      const catalog = await fetch(url + "/rest/v1/rpc/menu_prices", {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const data = await catalog.json();
      if (!catalog.ok && data.code !== "PGRST202") return fail(503);
      return Response.json({ table: value, catalog: catalog.ok ? data : {} });
    }
    return Number.isSafeInteger(value) && value > 0
      ? Response.json({ number: value })
      : fail(503);
  } catch {
    return fail(503);
  }
}
