"use client";
import { useEffect, useState } from "react";
import { monthSales, type Sale } from "./actions";
import { dishName, kitchenName } from "../caisse/model";
import { useLang } from "./lang";

const example: Sale[] = [
  ["09", 50, 480],
  ["02", 38, 200],
  ["15", 27, 350],
  ["29", 24, 70],
  ["21", 11, 600],
].map(([n, quantity, price]) => ({
  item: "a86b5e7a-18d1-4890-8d70-0000000000" + n,
  quantity: Number(quantity),
  total: Number(quantity) * Number(price) * 100,
}));

/** Dishes paid in Sidi Bou during the month of the chosen day. */
export default function TopDishes({
  day,
  demo,
}: {
  day: string;
  demo: boolean;
}) {
  const { t, money, lang } = useLang();
  const [loaded, setLoaded] = useState<Sale[] | null>();
  useEffect(() => {
    if (demo) return;
    let active = true;
    monthSales(day)
      .catch(() => null)
      .then((rows) => {
        if (active) setLoaded(rows);
      });
    return () => {
      active = false;
    };
  }, [day, demo]);
  const rows = demo ? example : loaded;
  const month = new Date(day + "T12:00:00Z").toLocaleDateString(
    lang === "th" ? "th-TH-u-ca-gregory" : "fr-FR",
    { month: "long", year: "numeric", timeZone: "Asia/Bangkok" },
  );
  const dishes = rows?.reduce((n, row) => n + row.quantity, 0) ?? 0;
  return (
    <div className="sb-card sb-stack">
      <div className="sb-row">
        <h3>{t("Plats les plus vendus")}</h3>
        <span>{month}</span>
      </div>
      {rows === undefined && <p>{t("Chargement…")}</p>}
      {rows === null && (
        <p role="alert">
          {t("Ventes indisponibles pour le moment. Réessaie plus tard.")}
        </p>
      )}
      {rows && !rows.length && <p>{t("Aucun plat payé ce mois-ci.")}</p>}
      {rows?.map((row, i) => (
        <div className="sb-sale" key={row.item}>
          <b>{i + 1}</b>
          <div>
            <span>
              {lang === "th" ? dishName(row.item, "th") : kitchenName(row.item)}
            </span>
            <i
              style={{ width: (100 * row.quantity) / rows[0].quantity + "%" }}
            />
          </div>
          <strong>{row.quantity}</strong>
          <small>{money(row.total)}</small>
        </div>
      ))}
      {!!rows?.length && (
        <p>
          {dishes} {t("vendus au total")}
        </p>
      )}
      <p>{t("Seulement les commandes payées dans la caisse Sidi Bou.")}</p>
    </div>
  );
}
