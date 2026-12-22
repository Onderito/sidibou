export const categories = {
  supplies: "Achats et fournisseurs",
  wages: "Salaires",
  bills: "Loyer et charges",
  other: "Autres dépenses",
};
export type Category = keyof typeof categories;
export const keys = Object.keys(categories) as Category[];
export type Expense = {
  category: Category;
  supplier: string;
  invoice: string;
  receipt?: string;
  amount: number;
};
export type Day = Record<Category, number> & {
  business_day: string;
  /** Total: manual entry plus payments taken in Sidi Bou. */
  sales: number;
  manual?: number;
  paid?: number;
  balance: number;
  guests: number | null;
  revision: number;
  expenses: Expense[];
};
export type Order = {
  id: number;
  table: string;
  time: string;
  state: string;
  total: number;
  paid?: boolean;
  voided?: boolean;
  note: string;
  lines: { name_th: string; name_ar: string; quantity: number }[];
};
export type Snapshot = {
  days: Day[];
  orders: Order[];
  items: Record<string, { price: number; available: boolean }>;
  profile: { name: string; target: number };
  payments?: { cash: number; card: number; promptpay: number; count: number };
  corrections?: {
    kind: "payment" | "order";
    id: number;
    total: number;
    reason: string;
    time: string;
  }[];
  legacy?: boolean;
};
export const money = (v: number, lang = "fr") =>
  (v / 100).toLocaleString(lang === "th" ? "th-TH" : "fr-FR", {
    maximumFractionDigits: 2,
  }) + " ฿";
export const date = (day: string, n = 0) =>
  new Date(Date.parse(day + "T12:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const pretty = (day: string, short = false, lang = "fr") =>
  new Date(day + "T12:00:00Z").toLocaleDateString(
    lang === "th" ? "th-TH-u-ca-gregory" : "fr-FR",
    {
      day: "numeric",
      month: short ? "short" : "long",
      year: short ? undefined : "numeric",
      timeZone: "Asia/Bangkok",
    },
  );
export function sample(day: string): Snapshot {
  const days = Array.from({ length: 31 }, (_, i) => {
    const sales =
      [23800, 19200, 26500, 30800, 22400, 27100, 34600][
        ((Math.floor(Date.parse(date(day, i - 30)) / 86400000) % 7) + 7 + 1) % 7
      ] * 100;
    const supplies = Math.round((sales * 0.245) / 100) * 100,
      wages = 540000,
      bills = 130000,
      other = 45000;
    return {
      business_day: date(day, i - 30),
      sales,
      guests: Math.round(sales / 69200),
      supplies,
      wages,
      bills,
      other,
      balance: sales - supplies - wages - bills - other,
      revision: 1,
      expenses: [
        {
          category: "supplies" as const,
          supplier: "Marché de Phuket",
          invoice: "EX-01",
          amount: supplies,
        },
      ],
    };
  });
  return {
    days,
    profile: { name: "Sidi Bou", target: 3600000 },
    items: {},
    orders: ["pending", "sending", "transfer_complete", "needs_review"].map(
      (state, i) => ({
        state,
        id: 128 - i,
        table: String(3 + i),
        total: 75000,
        time: day + "T" + (14 - i) + ":25:00+07:00",
        note: "",
        lines: [
          { quantity: 2, name_th: "บริกตูนิเซีย", name_ar: "بريك تونسي" },
          {
            quantity: 1,
            name_th: "แซนด์วิชไส้กรอกเมอร์เกซ",
            name_ar: "شطيرة مرقاز",
          },
        ],
      }),
    ),
  };
}
