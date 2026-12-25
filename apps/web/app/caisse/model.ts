import menu from "../menu.json";
import menuThai from "../manager/menu-th.json";
import { choices, parseLine, type Choice } from "../options";

export type Line = {
  item: string;
  quantity: number;
  unit: number;
  options: Choice[];
  name_th: string;
};
export type Order = {
  id: number;
  table: number;
  total: number;
  state: string;
  time: string;
  note: string;
  lines: Line[];
};
export type Method = "cash" | "card" | "promptpay";
export type Payment = {
  id: number;
  table: string;
  method: Method;
  total: number;
  received: number;
  time: string;
  cancelled: boolean;
  orders: Order[];
};
export type State = {
  tables: { id: number; label: string }[];
  orders: Order[];
  items: Record<string, { price: number; available: boolean }>;
  payments: Payment[];
};
export type Cart = Record<string, number>;
export type Draft = {
  cart: Cart;
  note: string;
  /** Set once sent: the same request is repeated until its outcome is known. */
  request?: string;
  prices?: Record<string, number>;
};

const dishes = new Map(menu.flatMap((s) => s.items.map((i) => [i.id, i.name])));
export const dishName = (id: string, lang: "fr" | "th" | "en") =>
  lang === "th"
    ? (menuThai[id as keyof typeof menuThai] ?? dishes.get(id)?.[1] ?? "?")
    : (dishes.get(id)?.[lang === "en" ? 1 : 0] ?? "?");
/** The same dish name exists as a sandwich and as a grill. */
export const kitchenName = (id: string) => {
  const name = dishName(id, "fr");
  const n = Number(id.slice(-2));
  return n >= 12 && n <= 16 && !name.startsWith("Sandwich")
    ? "Sandwich " + name.toLowerCase()
    : name;
};
export const choiceName = (code: Choice, lang: "fr" | "th" | "en") =>
  choices[code][lang === "th" ? 3 : lang === "en" ? 1 : 0];

export const toCart = (cart: Cart, prices: Record<string, number>) =>
  Object.entries(cart).map(([key, quantity]) => {
    const { id, codes } = parseLine(key);
    return { item_id: id, quantity, price: prices[key], options: codes };
  });

type Row = {
  left: string;
  right?: string;
  style?: "title" | "bold" | "rule" | "center";
};
const amount = (satang: number) =>
  (satang / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const clock = (time: string) =>
  new Date(time).toLocaleString("en-GB", {
    timeZone: "Asia/Bangkok",
    dateStyle: "short",
    timeStyle: "short",
  });
const methods: Record<Method, string> = {
  cash: "เงินสด / Cash",
  card: "บัตร / Card",
  promptpay: "พร้อมเพย์ / PromptPay",
};
export const live = (payments: Payment[]) =>
  payments.filter((p) => !p.cancelled);
export const paidWith = (payments: Payment[], method: Method) =>
  live(payments)
    .filter((p) => p.method === method)
    .reduce((n, p) => n + p.total, 0);
/** Every dish paid today, most sold first. */
export function soldDishes(payments: Payment[]) {
  const sold = new Map<string, number>();
  for (const line of live(payments).flatMap((p) =>
    p.orders.flatMap((o) => o.lines),
  ))
    sold.set(line.item, (sold.get(line.item) ?? 0) + line.quantity);
  return [...sold].sort((a, b) => b[1] - a[1]);
}
/** End of the day, French and Thai. */
export function dayReport(state: State): Row[] {
  const paid = live(state.payments);
  const total = paid.reduce((n, p) => n + p.total, 0);
  const open = state.orders.reduce((n, o) => n + o.total, 0);
  const cancelled = state.payments.length - paid.length;
  const rule: Row = { left: "", style: "rule" };
  return [
    { left: "Sidi Bou", style: "title" },
    { left: "Total du jour / ยอดขายวันนี้", style: "center" },
    { left: clock(new Date().toISOString()), style: "center" },
    rule,
    { left: "Total THB / รวม", right: amount(total), style: "bold" },
    ...(["cash", "card", "promptpay"] as const).map((m) => ({
      left: methods[m],
      right: amount(paidWith(state.payments, m)),
    })),
    { left: "Paiements / จำนวนบิล", right: String(paid.length) },
    ...(cancelled
      ? [{ left: "Annulés / ยกเลิก", right: String(cancelled) }]
      : []),
    ...(open
      ? [{ left: "Pas encore payé / ยังไม่จ่าย", right: amount(open) }]
      : []),
    rule,
    ...soldDishes(state.payments).flatMap(([id, quantity]): Row[] => [
      { left: kitchenName(id), right: String(quantity) },
      { left: "   " + dishName(id, "th") },
    ]),
  ];
}
/** Thai and English, like the receipts already used by the restaurant. No tax line. */
export function receipt(
  table: string,
  orders: Order[],
  payment?: Payment,
): Row[] {
  const total = orders.reduce((n, o) => n + o.total, 0);
  const rule: Row = { left: "", style: "rule" };
  return [
    { left: "Sidi Bou", style: "title" },
    { left: "Tunisian Kitchen & Grill · Phuket", style: "center" },
    {
      left: payment ? "ใบเสร็จ / Receipt" : "รายการอาหาร / Bill (not paid)",
      style: "center",
    },
    rule,
    ...(payment
      ? [{ left: "เลขที่ / No.", right: String(payment.id) } as Row]
      : []),
    { left: "โต๊ะ / Table", right: table },
    {
      left: "วันที่ / Date",
      right: clock(payment?.time ?? new Date().toISOString()),
    },
    rule,
    ...orders.flatMap((o) =>
      o.lines.flatMap((l): Row[] => [
        {
          left: `${l.quantity} x ${dishName(l.item, "en")}`,
          right: amount(l.quantity * l.unit),
        },
        { left: "   " + dishName(l.item, "th") },
        ...l.options.map((c) => ({
          left: `   - ${choiceName(c, "en")} / ${choiceName(c, "th")}`,
        })),
      ]),
    ),
    rule,
    { left: "รวม / Total THB", right: amount(total), style: "bold" },
    ...(payment
      ? [
          { left: methods[payment.method], right: amount(payment.received) },
          ...(payment.received > payment.total
            ? [
                {
                  left: "เงินทอน / Change",
                  right: amount(payment.received - payment.total),
                },
              ]
            : []),
        ]
      : []),
    rule,
    { left: "ขอบคุณค่ะ / Thank you", style: "center" },
  ];
}
