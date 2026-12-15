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
import { logout, updateSetting } from "./actions";
import {
  keys,
  money,
  pretty,
  date,
  type Order,
  type Snapshot,
  type Day,
} from "./model";
import menu from "../menu.json";
import Pairing from "./pairing";
import Tables from "./tables";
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
  sending: "Envoi USB",
  transfer_complete: "Transfert USB terminé",
  needs_review: "À vérifier",
};
function Orders({ orders }: { orders: Order[] }) {
  return (
    <>
      {!orders.length && (
        <p className="sb-empty">Aucune commande QR pour cette journée.</p>
      )}
      {orders.map((o) => (
        <details key={o.id}>
          <summary>
            <span>
              <b>
                #{o.id} · Table {o.table}
              </b>
              <small>
                {new Date(o.time).toLocaleTimeString("fr-FR", {
                  timeZone: "Asia/Bangkok",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </span>
            <em className={o.state}>{statuses[o.state] || o.state}</em>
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
          {o.note && <p>Note · {o.note}</p>}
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
    "Jour;Recettes THB;Dépenses THB;Solde THB;Clients",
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
            <p>Recettes cumulées</p>
            <h3>{rows.length ? money(sales) : "—"}</h3>
          </div>
          <div>
            <p>Solde cumulé</p>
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
            <h3>Activité</h3>
            <div className="sb-switch">
              {[1, 7, 30, 0].map((n) => (
                <button
                  key={n}
                  aria-pressed={selectedPeriod === n}
                  onClick={() => choose(n)}
                >
                  {n ? n + " j" : "Mois"}
                </button>
              ))}
            </div>
          </div>
          <div className="sb-legend">
            <span>Recettes</span>
            <span>Dépenses</span>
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
                    : "Non saisi")
                }
                aria-label={
                  pretty(dates[i]) +
                  " · " +
                  (d
                    ? money(d.sales) +
                      " de recettes, " +
                      money(d.sales - d.balance) +
                      " de dépenses"
                    : "Non saisi")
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
            {!rows.length && <p>Aucune journée saisie</p>}
          </div>
          <p>
            {pretty(dates[0], true)} – {pretty(day, true)} · {rows.length} sur{" "}
            {period} {period === 1 ? "jour" : "jours"}
          </p>
        </div>
        <div className="sb-card sb-stack">
          <h3>Répartition des dépenses</h3>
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
                  {["Achats", "Salaires", "Charges", "Autres"][i]}
                  <b>{rows.length ? money(costs[i]) : "—"}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {full && (
        <div className="sb-card sb-stack">
          <h3>Journal des recettes</h3>
          {!rows.length && <p>Aucune saisie sur cette période.</p>}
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
                <span>Solde {money(d.balance)}</span>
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
  const [msg, action, pending] = useActionState(updateSetting, "");
  return (
    <form className="sb-stack" action={action}>
      {children}
      <button disabled={pending || disabled} className="sb-outline">
        {pending ? "Enregistrement…" : "Enregistrer"}
      </button>
      {msg && <p role="status">{msg}</p>}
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
      (!dirty || window.confirm("Quitter sans enregistrer la saisie ?"))
    ) {
      mark(false);
      go(i);
    }
  }
  const settingsOff = !!legacy || demo;
  const metrics = [
    {
      label: "Recettes GPOS",
      value: current ? money(current.sales) : "—",
      icon: Wallet,
    },
    {
      label: "Dépenses",
      value: current ? money(current.sales - current.balance) : "—",
      icon: ShoppingBag,
    },
    { label: "Clients", value: current?.guests ?? "—", icon: UsersRound },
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
                <span>{name}</span>
              </button>
            );
          })}
        </div>
        <div className="sb-account">
          {demo ? (
            <a href="/manager">Quitter la démo</a>
          ) : (
            <form action={logout}>
              <button>
                <LogOut />
                Déconnexion
              </button>
            </form>
          )}
        </div>
      </aside>
      <div className="sb-content sb-stack">
        {demo && (
          <div className="sb-note">Démonstration · Données fictives</div>
        )}
        <div className="sb-row sb-title">
          <div>
            <p>PHUKET · THAÏLANDE</p>
            <h1>
              {tab === 0
                ? "Vue d’ensemble"
                : tab === 2
                  ? "Journal du jour"
                  : tabs[tab]}
            </h1>
          </div>
          <label className="sb-date">
            <CalendarDays size={18} />
            {day === today ? "Aujourd’hui" : pretty(day, true)}
            <input
              aria-label="Jour à Phuket"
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
          <p role="status">Journée enregistrée.</p>
        )}
        {legacy && (
          <div className="sb-note">
            Journal quotidien actif. La migration 00400 débloque l’historique,
            les factures, la carte et les commandes.{" "}
            <a href="?demo=1">Voir la démo</a>
          </div>
        )}
        {tab === 0 && (
          <>
            <div className="sb-hero">
              <span>Solde du jour</span>
              <strong>{current ? money(current.balance) : "— ฿"}</strong>
              <p>
                {!current
                  ? "Journée à renseigner"
                  : current.guests
                    ? money(current.sales / current.guests) + " par client"
                    : pretty(day)}
              </p>
              <button className="sb-primary" onClick={() => go(2)}>
                <Plus size={18} />
                {current ? "Modifier la journée" : "Saisir la journée"}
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
            {!!profile.target && current && (
              <div className="sb-card sb-goal">
                <div className="sb-row">
                  <span>Objectif · {money(profile.target)}</span>
                  <b>{Math.round((current.sales / profile.target) * 100)} %</b>
                </div>
                <progress
                  aria-label="Objectif de recettes"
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
        {(tab === 0 || tab === 3) && !legacy && (
          <div className="sb-card sb-stack">
            <div className="sb-row">
              <h3>Commandes QR · {orders.length}</h3>
              {tab === 0 ? (
                <button onClick={() => go(3)}>
                  Tout voir <ArrowUpRight size={16} />
                </button>
              ) : (
                !demo && (
                  <button onClick={() => router.refresh()}>
                    <RefreshCw size={16} />
                    Actualiser
                  </button>
                )
              )}
            </div>
            {tab === 3 && !demo && today === day && (
              <p>
                Actualisation toutes les 30 secondes tant que cet écran est
                visible.
              </p>
            )}
            <Orders orders={tab === 0 ? orders.slice(0, 3) : orders} />
            <p>Un transfert USB terminé ne confirme pas la sortie papier.</p>
          </div>
        )}
        {(tab === 3 || tab === 1) && legacy && (
          <p>Suivi indisponible avant activation.</p>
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
              placeholder="Rechercher un plat"
              aria-label="Rechercher un plat"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {menu.map((s) => {
              const list = s.items.filter((i) =>
                i.name
                  .join(" ")
                  .toLowerCase()
                  .includes(query.trim().toLowerCase()),
              );
              return list.length ? (
                <div className="sb-card sb-stack" key={s.title[0]}>
                  <h3>{s.title[0]}</h3>
                  {list.map((i) => {
                    const v = items[i.id] ?? {
                      available: true,
                      price: i.price,
                    };
                    return (
                      <details key={i.id}>
                        <summary>
                          <b>{i.name[0]}</b>
                          <span>{v.available ? "Disponible" : "Épuisé"}</span>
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
                            Prix en bahts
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
                            Disponible sur le menu QR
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
            <h3>Restaurant</h3>
            <Setting disabled={settingsOff}>
              <label>
                Nom affiché dans Manager
                <input
                  name="name"
                  required
                  maxLength={55}
                  defaultValue={profile.name}
                />
              </label>
              <label>
                Objectif de recettes par jour (฿)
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
            <p>Heure de Phuket · Baht thaïlandais</p>
            <p>
              Les recettes GPOS sont saisies manuellement. Les commandes QR ne
              sont jamais ajoutées au total.
            </p>
            <a href="?demo=1">Explorer la démo</a>
          </div>
        )}
      </div>
    </div>
  );
}
