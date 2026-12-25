"use client";
import { useActionState, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ChartColumn,
  ReceiptText,
  ClipboardList,
  Utensils,
  Settings,
  LogOut,
  UsersRound,
  Wallet,
  ShoppingBag,
  Plus,
  ChevronRight,
  RefreshCw,
  CalendarDays,
  Flower,
  ArrowUpRight,
  Download,
  ChevronDown,
} from "lucide-react";
import { logout, queueAction, updateSetting } from "./actions";
import { keys, date, type Order, type Snapshot, type Day } from "./model";
import menu from "../menu.json";
import menuThai from "./menu-th.json";
import { Flags, useLang } from "./lang";
import Pairing from "./pairing";
import Tables from "./tables";
import TopDishes from "./top-dishes";
import Editor from "./editor";

const tabs = [
  "Accueil",
  "Statistiques",
  "Dépenses",
  "Commandes",
  "Menu",
  "Paramètres",
];
const icons = [
  LayoutDashboard,
  ChartColumn,
  ReceiptText,
  ClipboardList,
  Utensils,
  Settings,
];
const colors = ["#174a9d", "#efb630", "#d25369", "#42a79b"];
const statuses: Record<string, string> = {
  pending: "En attente",
  sending: "Envoi en cours",
  transfer_complete: "Envoyée à l’imprimante",
  needs_review: "À vérifier",
  printed: "Imprimée",
  dismissed: "Écartée",
};
function Review({ id }: { id: number }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function settle(action: "printed" | "reprint") {
    if (
      !confirm(
        action === "printed"
          ? t("Le ticket papier est bien en cuisine ?")
          : t("La cuisine n’a pas le ticket ? Il sera imprimé à nouveau."),
      )
    )
      return;
    setBusy(true);
    const result = await queueAction(action, id).catch(() => null);
    setBusy(false);
    if (result) router.refresh();
    else setError("Action non confirmée. Actualise la page.");
  }
  return (
    <div className="sb-row">
      <button disabled={busy} onClick={() => settle("printed")}>
        {t("Ticket bien sorti")}
      </button>
      <button disabled={busy} onClick={() => settle("reprint")}>
        {t("Réimprimer")}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Orders({ orders, demo }: { orders: Order[]; demo: boolean }) {
  const { t, money } = useLang();
  return (
    <>
      {!orders.length && (
        <p className="sb-empty">
          {t("Aucune commande QR pour cette journée.")}
        </p>
      )}
      {orders.map((o) => (
        <details key={o.id}>
          <summary>
            <span>
              <b>
                #{o.id} {t("· Table")} {o.table}
              </b>
              <small>
                {new Date(o.time).toLocaleTimeString("fr-FR", {
                  timeZone: "Asia/Bangkok",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </span>
            <em className={o.state}>{t(statuses[o.state] || o.state)}</em>
            {(o.paid || o.voided) && (
              <small>{t(o.voided ? "Annulée" : "Payée")}</small>
            )}
            <b>{money(o.total)}</b>
            <ChevronDown size={16} />
          </summary>
          {o.lines.map((l, i) => (
            <div className="sb-row" key={i}>
              <b>{l.quantity} ×</b>
              <span lang="th">{l.name_th}</span>
              <span lang="ar" dir="rtl">
                {l.name_ar}
              </span>
            </div>
          ))}
          {o.note && (
            <p>
              {t("Note ·")} {o.note}
            </p>
          )}
          {o.state === "needs_review" && !demo && <Review id={o.id} />}
        </details>
      ))}
    </>
  );
}
function Stats({
  day,
  days,
  period: selectedPeriod,
  choose,
  full,
  link,
}: {
  day: string;
  days: Day[];
  period: number;
  choose: (n: number) => void;
  full: boolean;
  link: (d: string) => string;
}) {
  const { t, money, pretty } = useLang();
  const period = selectedPeriod || Number(day.slice(-2));
  const dates = Array.from({ length: period }, (_, i) =>
    date(day, i + 1 - period),
  );
  const series = dates.map((d) => days.find((v) => v.business_day === d));
  const rows = days.filter((d) => dates.includes(d.business_day));
  const sales = rows.reduce((s, d) => s + d.sales, 0),
    balance = rows.reduce((s, d) => s + d.balance, 0);
  const max = Math.max(
    1,
    ...rows.flatMap((d) => [d.sales, d.sales - d.balance]),
  );
  const costs = keys.map((k) => rows.reduce((s, d) => s + d[k], 0));
  let start = 0;
  const ring = costs
    .map((v, i) => {
      const a = start;
      start += (100 * v) / (sales - balance || 1);
      return colors[i] + " " + a + "% " + start + "%";
    })
    .join(",");
  const csv = [
    t("Jour;Recettes THB;Dépenses THB;Solde THB;Clients"),
    ...rows.map((d) =>
      [
        d.business_day,
        d.sales / 100,
        (d.sales - d.balance) / 100,
        d.balance / 100,
        d.guests,
      ]
        .join(";")
        .replaceAll(".", ","),
    ),
  ].join("\n");
  return (
    <>
      {full && (
        <div className="sb-card sb-row">
          <div>
            <p>{t("Recettes cumulées")}</p>
            <h3>{rows.length ? money(sales) : "—"}</h3>
          </div>
          <div>
            <p>{t("Solde cumulé")}</p>
            <h3>{rows.length ? money(balance) : "—"}</h3>
          </div>
          <a
            download={"sidi-bou-" + day + ".csv"}
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent("\ufeff" + csv)
            }
          >
            <Download size={18} /> CSV
          </a>
        </div>
      )}
      <div className="sb-charts">
        <div className="sb-card sb-stack">
          <div className="sb-row">
            <h3>{t("Activité")}</h3>
            <div className="sb-switch">
              {[1, 7, 30, 0].map((n) => (
                <button
                  key={n}
                  aria-pressed={selectedPeriod === n}
                  onClick={() => choose(n)}
                >
                  {n ? n + " " + t("j") : t("Mois")}
                </button>
              ))}
            </div>
          </div>
          <div className="sb-legend">
            <span>{t("Recettes")}</span>
            <span>{t("Dépenses")}</span>
          </div>
          <div className="sb-bars">
            {series.map((d, i) => (
              <a
                key={dates[i]}
                href={link(dates[i])}
                title={
                  pretty(dates[i]) +
                  " · " +
                  (d
                    ? money(d.sales) + " / " + money(d.sales - d.balance)
                    : t("Non saisi"))
                }
                aria-label={
                  pretty(dates[i]) +
                  " · " +
                  (d
                    ? money(d.sales) +
                      " " +
                      t("de recettes,") +
                      " " +
                      money(d.sales - d.balance) +
                      " " +
                      t("de dépenses")
                    : t("Non saisi"))
                }
              >
                <span>
                  <i style={{ height: d ? (100 * d.sales) / max + "%" : 0 }} />
                  <i
                    style={{
                      height: d ? (100 * (d.sales - d.balance)) / max + "%" : 0,
                    }}
                  />
                </span>
                <small>
                  {period > 7
                    ? i % 5 === 0
                      ? dates[i].slice(-2)
                      : ""
                    : pretty(dates[i], true)}
                </small>
              </a>
            ))}
            {!rows.length && <p>{t("Aucune journée saisie")}</p>}
          </div>
          <p>
            {pretty(dates[0], true)} – {pretty(day, true)} · {rows.length}{" "}
            {t("sur")} {period} {t(period === 1 ? "jour" : "jours")}
          </p>
        </div>
        <div className="sb-card sb-stack">
          <h3>{t("Répartition des dépenses")}</h3>
          <div className="sb-breakdown">
            <div
              className="sb-ring"
              style={{
                background:
                  sales === balance
                    ? "#eeeee8"
                    : "conic-gradient(" + ring + ")",
              }}
            >
              <b>{rows.length ? money(sales - balance) : "—"}</b>
            </div>
            <div>
              {keys.map((k, i) => (
                <div key={k} className="sb-row">
                  <i style={{ background: colors[i] }} />
                  {[t("Achats"), t("Salaires"), t("Charges"), t("Autres")][i]}
                  <b>{rows.length ? money(costs[i]) : "—"}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {full && (
        <div className="sb-card sb-stack">
          <h3>{t("Journal des recettes")}</h3>
          {!rows.length && <p>{t("Aucune saisie sur cette période.")}</p>}
          {rows
            .slice()
            .reverse()
            .map((d) => (
              <a
                key={d.business_day}
                href={link(d.business_day)}
                className="sb-row"
              >
                <b>{pretty(d.business_day, true)}</b>
                <span>{money(d.sales)}</span>
                <span>
                  {t("Solde")} {money(d.balance)}
                </span>
                <ChevronRight size={16} />
              </a>
            ))}
        </div>
      )}
    </>
  );
}

function Setting({
  children,
  disabled,
}: {
  children: React.ReactNode;
  disabled: boolean;
}) {
  const { t } = useLang();
  const [msg, action, pending] = useActionState(updateSetting, "");
  return (
    <form className="sb-stack" action={action}>
      {children}
      <button disabled={pending || disabled} className="sb-outline">
        {pending ? t("Enregistrement…") : t("Enregistrer")}
      </button>
      {msg && <p role="status">{t(msg)}</p>}
    </form>
  );
}

export default function Dashboard({
  day,
  today,
  data,
  demo,
  saved,
}: {
  day: string;
  today: string;
  data: Snapshot;
  demo: boolean;
  saved: boolean;
}) {
  const { t, money, pretty, lang } = useLang();
  const dish = (i: { id: string; name: string[] }) =>
    lang === "th"
      ? (menuThai[i.id as keyof typeof menuThai] ?? i.name[0])
      : i.name[0];
  const [tab, setTab] = useState(0);
  const [period, choose] = useState(7);
  const [query, search] = useState("");
  const router = useRouter();
  const { days, orders, items, profile, legacy } = data;
  useEffect(() => {
    if (tab !== 3 || legacy || demo || day !== today) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, tab, legacy, demo, day, today]);
  const current = days.find((d) => d.business_day === day);
  const link = (d: string) => "?day=" + d + (demo ? "&demo=1" : "");
  const go = (i: number) => {
    setTab(i);
    window.scrollTo(0, 0);
  };
  const [dirty, mark] = useState(false);
  useEffect(() => {
    if (!dirty || demo) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, demo]);
  function navigate(i: number) {
    if (
      tab !== i &&
      (!dirty || window.confirm(t("Quitter sans enregistrer la saisie ?")))
    ) {
      mark(false);
      go(i);
    }
  }
  const settingsOff = !!legacy || demo;
  const metrics = [
    {
      label: t("Recettes du jour"),
      value: current ? money(current.sales) : "—",
      icon: Wallet,
    },
    {
      label: t("Dépenses"),
      value: current ? money(current.sales - current.balance) : "—",
      icon: ShoppingBag,
    },
    { label: t("Clients"), value: current?.guests ?? "—", icon: UsersRound },
  ];
  return (
    <div className="sb-shell">
      <aside>
        <div className="sb-brand">
          <Flower />
          <span>{profile.name}</span>
        </div>
        <div className="sb-tabs" role="navigation">
          {tabs.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                <Icon />
                <span>{t(name)}</span>
              </button>
            );
          })}
        </div>
        <div className="sb-account">
          <Flags />
          {demo ? (
            <a href="/manager">{t("Quitter la démo")}</a>
          ) : (
            <form
              action={logout}
              onSubmit={(e) => {
                if (
                  !confirm(
                    t(
                      "Se déconnecter ? Il faudra saisir à nouveau l’e-mail et le mot de passe.",
                    ),
                  )
                )
                  e.preventDefault();
              }}
            >
              <button>
                <LogOut />
                {t("Déconnexion")}
              </button>
            </form>
          )}
        </div>
      </aside>
      <div className="sb-content sb-stack">
        {demo && (
          <div className="sb-note">{t("Démonstration · Données fictives")}</div>
        )}
        <div className="sb-row sb-title">
          <div>
            <p>{t("PHUKET · THAÏLANDE")}</p>
            <h1>
              {tab === 0
                ? t("Vue d’ensemble")
                : tab === 2
                  ? t("Journal du jour")
                  : t(tabs[tab])}
            </h1>
          </div>
          <label className="sb-date">
            <CalendarDays size={18} />
            {day === today ? t("Aujourd’hui") : pretty(day, true)}
            <input
              aria-label={t("Jour à Phuket")}
              type="date"
              min="2000-01-01"
              max={today}
              defaultValue={day}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid)
                  location.assign(link(e.target.value));
              }}
            />
          </label>
        </div>
        {saved && current && !demo && tab === 0 && (
          <p role="status">{t("Journée enregistrée.")}</p>
        )}
        {legacy && (
          <div className="sb-note">
            {t(
              "Journal quotidien actif. La migration 00400 débloque l’historique, les factures, la carte et les commandes.",
            )}{" "}
            <a href="?demo=1">{t("Voir la démo")}</a>
          </div>
        )}
        {tab === 0 && (
          <>
            <div className="sb-hero">
              <span>{t("Solde du jour")}</span>
              <strong>{current ? money(current.balance) : "— ฿"}</strong>
              <p>
                {!current
                  ? t("Journée à renseigner")
                  : current.guests
                    ? money(current.sales / current.guests) +
                      " " +
                      t("par client")
                    : pretty(day)}
              </p>
              <button className="sb-primary" onClick={() => go(2)}>
                <Plus size={18} />
                {current?.revision
                  ? t("Modifier la journée")
                  : t("Saisir la journée")}
              </button>
            </div>
            <div className="sb-metrics">
              {metrics.map((m) => (
                <div className="sb-card" key={m.label}>
                  <m.icon />
                  <div>
                    <p>{m.label}</p>
                    <b>{m.value}</b>
                  </div>
                </div>
              ))}
            </div>
            {!!data.payments?.count && (
              <div className="sb-card sb-stack">
                <h3>{t("Encaissé dans Sidi Bou")}</h3>
                {(
                  [
                    ["cash", "Espèces"],
                    ["card", "Carte"],
                    ["promptpay", "PromptPay"],
                  ] as const
                ).map(([key, label]) => (
                  <div className="sb-row" key={key}>
                    <span>{t(label)}</span>
                    <b>{money(data.payments![key])}</b>
                  </div>
                ))}
              </div>
            )}
            {!!data.corrections?.length && (
              <div className="sb-card sb-stack">
                <h3>{t("Annulations du jour")}</h3>
                {data.corrections.map((c) => (
                  <div className="sb-row" key={c.kind + c.id}>
                    <span>
                      {t(c.kind === "payment" ? "Paiement" : "Commande")} {c.id}{" "}
                      · {t(c.reason)}
                    </span>
                    <b>{money(c.total)}</b>
                  </div>
                ))}
              </div>
            )}
            {!!profile.target && current && (
              <div className="sb-card sb-goal">
                <div className="sb-row">
                  <span>
                    {t("Objectif ·")} {money(profile.target)}
                  </span>
                  <b>{Math.round((current.sales / profile.target) * 100)} %</b>
                </div>
                <progress
                  aria-label={t("Objectif de recettes")}
                  value={current.sales}
                  max={profile.target}
                />
              </div>
            )}
          </>
        )}
        {(tab === 0 || tab === 1) && !legacy && (
          <Stats
            day={day}
            days={days}
            period={period}
            choose={choose}
            full={tab === 1}
            link={link}
          />
        )}
        {tab === 1 && !legacy && <TopDishes key={day} day={day} demo={demo} />}
        {(tab === 0 || tab === 3) && !legacy && (
          <div className="sb-card sb-stack">
            <div className="sb-row">
              <h3>
                {t("Commandes")} · {orders.length}
              </h3>
              {tab === 0 ? (
                <button onClick={() => go(3)}>
                  {t("Tout voir")} <ArrowUpRight size={16} />
                </button>
              ) : (
                !demo && (
                  <button onClick={() => router.refresh()}>
                    <RefreshCw size={16} />
                    {t("Actualiser")}
                  </button>
                )
              )}
            </div>
            {tab === 3 && !demo && today === day && (
              <p>
                {t(
                  "Actualisation toutes les 30 secondes tant que cet écran est visible.",
                )}
              </p>
            )}
            <Orders
              orders={tab === 0 ? orders.slice(0, 3) : orders}
              demo={demo}
            />
            <p>
              {t(
                "« Envoyée à l’imprimante » ne garantit pas que le papier est sorti.",
              )}
            </p>
          </div>
        )}
        {(tab === 3 || tab === 1) && legacy && (
          <p>{t("Suivi indisponible avant activation.")}</p>
        )}
        {tab === 2 && (
          <div
            onChange={() => mark(true)}
            onClick={(e) => {
              if ((e.target as Element).closest("button[aria-label]"))
                mark(true);
            }}
          >
            <Editor
              key={day + "-" + current?.revision}
              data={current}
              day={day}
              legacy={!!legacy}
              demo={demo}
            />
          </div>
        )}
        {tab === 4 && (
          <>
            <input
              type="search"
              placeholder={t("Rechercher un plat")}
              aria-label={t("Rechercher un plat")}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {menu.map((s) => {
              const list = s.items.filter((i) =>
                [...i.name, dish(i)]
                  .join(" ")
                  .toLowerCase()
                  .includes(query.trim().toLowerCase()),
              );
              return list.length ? (
                <div className="sb-card sb-stack" key={s.title[0]}>
                  <h3>{t(s.title[0])}</h3>
                  {list.map((i) => {
                    const v = items[i.id] ?? {
                      available: true,
                      price: i.price,
                    };
                    return (
                      <details key={i.id}>
                        <summary>
                          <b>{dish(i)}</b>
                          <span>
                            {v.available ? t("Disponible") : t("Épuisé")}
                          </span>
                          <b>{v.price} ฿</b>
                          <ChevronDown size={16} />
                        </summary>
                        <Setting disabled={settingsOff || !items[i.id]}>
                          <input type="hidden" name="id" value={i.id} />
                          <input
                            type="hidden"
                            name="oldPrice"
                            value={v.price}
                          />
                          <input
                            type="hidden"
                            name="oldAvailable"
                            value={String(v.available)}
                          />
                          <label>
                            {t("Prix en bahts")}
                            <input
                              type="number"
                              name="price"
                              required
                              min={1}
                              max={99999}
                              defaultValue={v.price}
                            />
                          </label>
                          <label className="sb-row">
                            {t("Disponible sur le menu QR")}
                            <input
                              type="checkbox"
                              name="available"
                              defaultChecked={v.available}
                            />
                          </label>
                        </Setting>
                      </details>
                    );
                  })}
                </div>
              ) : null;
            })}
          </>
        )}
        {tab === 5 && !legacy && !demo && <Pairing />}
        {tab === 5 && !legacy && <Tables demo={demo} />}
        {tab === 5 && (
          <div className="sb-card sb-stack">
            <h3>{t("Restaurant")}</h3>
            <Setting disabled={settingsOff}>
              <label>
                {t("Nom affiché dans Manager")}
                <input
                  name="name"
                  required
                  maxLength={55}
                  defaultValue={profile.name}
                />
              </label>
              <label>
                {t("Objectif de recettes par jour (฿)")}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  max={9999999.99}
                  required
                  name="target"
                  defaultValue={profile.target / 100}
                />
              </label>
            </Setting>
            <p>{t("Heure de Phuket · Baht thaïlandais")}</p>
            <p>
              {t(
                "Les paiements pris dans la caisse Sidi Bou s’ajoutent tout seuls aux recettes. Une commande non payée n’est pas comptée.",
              )}
            </p>
            <a href="?demo=1">{t("Explorer la démo")}</a>
          </div>
        )}
      </div>
    </div>
  );
}
