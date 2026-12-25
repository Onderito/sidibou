"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Calculator,
  CreditCard,
  Minus,
  Plus,
  Printer,
  QrCode,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import menu from "../menu.json";
import {
  extraPrice,
  extras,
  fee,
  fullOptions,
  parseLine,
  sauces,
  type Choice,
} from "../options";
import { Flags, useLang } from "../manager/lang";
import { useInApp } from "./in-app";
import {
  choiceName,
  dayReport,
  dishName,
  kitchenName,
  live,
  paidWith,
  soldDishes,
  receipt,
  toCart,
  type Draft,
  type Method,
  type Order,
  type Payment,
  type State,
} from "./model";

class Refused extends Error {
  constructor(public status: number) {
    super();
  }
}
async function call<T>(action: string, data: object = {}): Promise<T> {
  const result = await fetch("/caisse/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  // No answer or 503: the server may have saved it. Repeat the same request, never a new one.
  if (!result || result.status >= 500) throw new Refused(0);
  if (!result.ok) throw new Refused(result.status);
  return result.json();
}
const reasons: Record<number, string> = {
  0: "Pas de réponse. Vérifie Internet puis touche « Réessayer ».",
  401: "Caisse non activée.",
  409: "L’addition a changé. Vérifie-la puis recommence.",
  410: "Cette table est désactivée.",
  412: "Un prix ou un plat a changé. Vérifie la commande puis renvoie-la.",
  429: "Trop de commandes sur cette table. Attends une minute.",
};
const explain = (error: unknown) =>
  reasons[(error as Refused).status] ?? "Action refusée. Vérifie la saisie.";

const empty: Draft = { cart: {}, note: "" };
const storage = "sidibou.till.drafts";
function load(): Record<number, Draft> {
  try {
    return JSON.parse(localStorage.getItem(storage) || "{}");
  } catch {
    return {};
  }
}

function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLang();
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      className="till-dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="till-bar">
        <h3>{title}</h3>
        <button type="button" aria-label={t("Fermer")} onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function Options({
  id,
  price,
  add,
  close,
}: {
  id: string;
  price: number;
  add: (codes: Choice[]) => void;
  close: () => void;
}) {
  const { t, lang } = useLang();
  const [codes, set] = useState<Choice[]>([]);
  const sauce = codes.find((c) => sauces.includes(c));
  const toggle = (c: Choice) => {
    let next = codes.filter((v) => v !== c);
    if (!codes.includes(c)) {
      if (sauces.includes(c)) next = next.filter((v) => !sauces.includes(v));
      next.push(c);
    }
    if (!next.some((v) => sauces.includes(v)))
      next = next.filter((v) => v !== "apart");
    set(next);
  };
  const group = (title: string, keys: Choice[]) => (
    <fieldset className="till-options">
      <legend>{t(title)}</legend>
      {keys.map((c) => (
        <button
          type="button"
          key={c}
          aria-pressed={codes.includes(c)}
          disabled={
            (c === "harissa" && codes.includes("mild")) ||
            (c === "mild" && sauce === "harissa")
          }
          onClick={() => toggle(c)}
        >
          {choiceName(c, lang)}
          {fee(c) > 0 && <b>+{fee(c)} ฿</b>}
        </button>
      ))}
    </fieldset>
  );
  return (
    <Dialog title={dishName(id, lang)} close={close}>
      {fullOptions(id) && group("Sauce (une seule)", sauces)}
      {fullOptions(id) && group("Suppléments", extras)}
      {group(
        "Pour la cuisine",
        sauce ? ["mild", "onion", "apart"] : ["mild", "onion"],
      )}
      <button
        type="button"
        className="sb-primary till-big"
        onClick={() => add([...codes].sort())}
      >
        {t("Ajouter")} · {price + extraPrice(codes)} ฿
      </button>
    </Dialog>
  );
}

function Pay({
  table,
  orders,
  done,
  close,
}: {
  table: State["tables"][number];
  orders: Order[];
  done: (id: number) => void;
  close: () => void;
}) {
  const { t, money } = useLang();
  const total = orders.reduce((n, o) => n + o.total, 0);
  const [method, setMethod] = useState<Method>("cash");
  const [given, setGiven] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<string | null>(null);
  const received =
    method === "cash" && given ? Math.round(Number(given) * 100) : total;
  const locked = busy || request !== null;
  const notes = [100, 500, 1000]
    .map((n) => Math.ceil(total / 100 / n) * n)
    .filter((n, i, all) => n * 100 > total && all.indexOf(n) === i);
  async function confirmPayment() {
    const id = request ?? crypto.randomUUID();
    setRequest(id);
    setBusy(true);
    setError("");
    try {
      const { payment } = await call<{ payment: number }>("pay", {
        request: id,
        table: table.id,
        orders: orders.map((o) => o.id),
        total,
        method,
        received,
      });
      done(payment);
    } catch (e) {
      if ((e as Refused).status) setRequest(null);
      setError(explain(e));
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={t("Encaisser") + " · " + t("Table") + " " + table.label}
      close={() => {
        if (!locked) close();
      }}
    >
      <p className="till-total">{money(total)}</p>
      <div className="till-methods">
        {(
          [
            ["cash", "Espèces", Banknote],
            ["card", "Carte", CreditCard],
            ["promptpay", "PromptPay", QrCode],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            type="button"
            key={value}
            aria-pressed={method === value}
            disabled={locked}
            onClick={() => setMethod(value)}
          >
            <Icon />
            {t(label)}
          </button>
        ))}
      </div>
      {method === "cash" ? (
        <>
          <label>
            {t("Le client donne (฿)")}
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder={String(total / 100)}
              value={given}
              disabled={locked}
              onChange={(e) => setGiven(e.target.value)}
            />
          </label>
          <div className="till-methods">
            <button
              type="button"
              disabled={locked}
              onClick={() => setGiven("")}
            >
              {t("Compte juste")}
            </button>
            {notes.map((n) => (
              <button
                type="button"
                key={n}
                disabled={locked}
                onClick={() => setGiven(String(n))}
              >
                {n.toLocaleString("en-US")} ฿
              </button>
            ))}
          </div>
          <p className="till-change">
            {t("À rendre")} <b>{money(Math.max(0, received - total))}</b>
          </p>
        </>
      ) : (
        <p>
          {t(
            "Vérifie d’abord que le paiement est accepté sur le terminal ou le téléphone. Sidi Bou enregistre seulement le mode de paiement.",
          )}
        </p>
      )}
      {error && <p role="alert">{t(error)}</p>}
      <button
        type="button"
        className="sb-primary till-big"
        disabled={busy || !(received >= total)}
        onClick={confirmPayment}
      >
        {busy
          ? t("Enregistrement…")
          : request
            ? t("Réessayer")
            : t("Paiement reçu")}
      </button>
    </Dialog>
  );
}

const causes = {
  void: ["Erreur de saisie", "Client parti", "Plat indisponible", "Test"],
  cancel: [
    "Mauvais mode de paiement",
    "Mauvaise table",
    "Client remboursé",
    "Test",
  ],
};

export default function Till() {
  const { t, lang, money } = useLang();
  const inApp = useInApp();
  const [state, setState] = useState<State | null>(null);
  const [problem, setProblem] = useState(0);
  const [offline, setOffline] = useState(false);
  const [tableId, setTable] = useState<number | null>(null);
  const [history, showHistory] = useState(false);
  const [closing, showClosing] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [section, setSection] = useState(0);
  const [choosing, choose] = useState<string | null>(null);
  const [excluded, exclude] = useState<number[]>([]);
  const [paying, pay] = useState(false);
  const [paid, setPaid] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState<{
    action: "void" | "cancel";
    id: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const loading = useRef(false);

  const refresh = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      setState(await call<State>("state"));
      setProblem(0);
      setOffline(false);
    } catch (e) {
      const status = (e as Refused).status;
      if (status) setProblem(status);
      else setOffline(true);
    } finally {
      loading.current = false;
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(() => {
      setDrafts(load());
      void refresh();
    });
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  function save(id: number, draft: Draft) {
    // Written at once: a payment terminal can lose power at any time.
    const next = { ...load(), [id]: draft };
    if (!Object.keys(draft.cart).length && !draft.note) delete next[id];
    localStorage.setItem(storage, JSON.stringify(next));
    setDrafts(next);
  }
  function print(rows: ReturnType<typeof receipt>) {
    if (!window.SidiBou) {
      setMessage(
        "L’impression marche seulement depuis l’application de la caisse.",
      );
      return;
    }
    const sidibouPrinted = (ok: boolean) =>
      setMessage(
        ok
          ? "Envoyé à l’imprimante."
          : "Pas imprimé. Vérifie l’imprimante puis réessaie.",
      );
    Object.assign(window, { sidibouPrinted });
    window.SidiBou.printReceipt(JSON.stringify(rows));
  }

  if (!state)
    return (
      <div role="main" className="till-wait sb-stack">
        <h1>Sidi Bou</h1>
        <Flags path="/caisse" />
        {problem === 401 ? (
          <>
            <h3>{t("Caisse non activée")}</h3>
            <p>
              {t(
                "Le responsable doit accepter cette caisse et activer l’impression dans Manager. Cette page s’ouvrira ensuite toute seule.",
              )}
            </p>
          </>
        ) : (
          <p role="status">
            {offline
              ? t("Pas de connexion Internet. Nouvel essai automatique…")
              : problem
                ? t("Caisse indisponible. Préviens le responsable.")
                : t("Chargement…")}
          </p>
        )}
        {inApp && (
          <button
            className="sb-outline"
            onClick={() => window.SidiBou?.settings()}
          >
            <Settings size={18} />
            {t("Imprimante et réglages")}
          </button>
        )}
      </div>
    );

  const table = state.tables.find((x) => x.id === tableId);
  const open = table ? state.orders.filter((o) => o.table === table.id) : [];
  const chosen = open.filter((o) => !excluded.includes(o.id));
  const due = chosen.reduce((n, o) => n + o.total, 0);
  const draft = (table && drafts[table.id]) || empty;
  const priceOf = (key: string) => {
    const { id, codes } = parseLine(key);
    return (state.items[id]?.price ?? 0) + extraPrice(codes);
  };
  const shown = (key: string) => draft.prices?.[key] ?? priceOf(key);
  const basket = Object.entries(draft.cart);
  const basketTotal = basket.reduce((n, [k, q]) => n + q * shown(k), 0);
  const frozen = busy || !!draft.request;
  const receiptOf = (p: Payment) => receipt(p.table, p.orders, p);
  const payment = state.payments.find((p) => p.id === paid);

  function change(key: string, by: number) {
    if (!table || frozen) return;
    const quantity = Math.min(20, (draft.cart[key] || 0) + by);
    const cart = { ...draft.cart, [key]: quantity };
    if (quantity < 1) delete cart[key];
    if (Object.keys(cart).length > 31) return;
    save(table.id, { ...draft, cart });
    setMessage("");
  }
  async function send() {
    if (!table || busy || !basket.length) return;
    const pending: Draft = {
      ...draft,
      request: draft.request ?? crypto.randomUUID(),
      prices:
        draft.prices ??
        Object.fromEntries(basket.map(([k]) => [k, priceOf(k)])),
    };
    save(table.id, pending);
    setBusy(true);
    setMessage("");
    try {
      await call("order", {
        table: table.id,
        request: pending.request,
        cart: toCart(pending.cart, pending.prices!),
        note: pending.note,
      });
      save(table.id, empty);
      setMessage("Commande envoyée en cuisine.");
    } catch (e) {
      if ((e as Refused).status)
        save(table.id, { cart: pending.cart, note: pending.note });
      setMessage(explain(e));
    }
    await refresh();
    setBusy(false);
  }
  async function correct(reason: string) {
    if (!correcting) return;
    const { action, id } = correcting;
    setCorrecting(null);
    setBusy(true);
    try {
      await call(action, {
        [action === "void" ? "order" : "payment"]: id,
        reason,
      });
      setMessage("Annulation enregistrée.");
    } catch (e) {
      setMessage(explain(e));
    }
    await refresh();
    setBusy(false);
  }

  const header = (
    <header className="till-head">
      {table || history ? (
        <button
          onClick={() => {
            setTable(null);
            showHistory(false);
            exclude([]);
            setMessage("");
          }}
        >
          <ArrowLeft />
          {t("Tables")}
        </button>
      ) : (
        <span className="till-brand">Sidi Bou</span>
      )}
      <h1>
        {table
          ? t("Table") + " " + table.label
          : history
            ? t("Paiements du jour")
            : t("Caisse")}
      </h1>
      <Flags path="/caisse" />
      {!table && !history && (
        <>
          <button onClick={() => showHistory(true)}>{t("Paiements")}</button>
          <a href="/manager">{t("Gestion")}</a>
        </>
      )}
      {inApp && (
        <button
          aria-label={t("Imprimante et réglages")}
          onClick={() => window.SidiBou?.settings()}
        >
          <Settings />
        </button>
      )}
    </header>
  );
  const notices = (
    <>
      {offline && (
        <p className="till-notice bad" role="alert">
          {t(
            "Pas de connexion Internet. Les montants peuvent ne pas être à jour.",
          )}
        </p>
      )}
      {problem === 401 && (
        <p className="till-notice bad" role="alert">
          {t("Caisse non activée.")}
        </p>
      )}
      {message && (
        <p className="till-notice" role="status">
          {t(message)}
        </p>
      )}
    </>
  );

  return (
    <div role="main" className="till">
      {header}
      {notices}
      {history ? (
        <div className="till-scroll">
          {!state.payments.length && <p>{t("Aucun paiement aujourd’hui.")}</p>}
          {state.payments.map((p) => (
            <div className="till-row" key={p.id}>
              <div>
                <b>
                  {t("Reçu")} {p.id} · {t("Table")} {p.table}
                </b>
                <small>
                  {new Date(p.time).toLocaleTimeString("fr-FR", {
                    timeZone: "Asia/Bangkok",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  ·{" "}
                  {t(
                    { cash: "Espèces", card: "Carte", promptpay: "PromptPay" }[
                      p.method
                    ],
                  )}
                </small>
              </div>
              <b>{money(p.total)}</b>
              {p.cancelled ? (
                <em>{t("Annulé")}</em>
              ) : (
                <>
                  <button
                    className="sb-outline"
                    onClick={() => print(receiptOf(p))}
                  >
                    <Printer size={18} />
                    {t("Reçu")}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      setCorrecting({ action: "cancel", id: p.id })
                    }
                  >
                    {t("Annuler le paiement")}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      ) : !table ? (
        <div className="till-tables">
          {!state.tables.length && (
            <p>{t("Aucune table. Le responsable les crée dans Manager.")}</p>
          )}
          {state.tables.map((x) => {
            const bill = state.orders.filter((o) => o.table === x.id);
            return (
              <button
                key={x.id}
                className={bill.length ? "busy" : ""}
                onClick={() => {
                  setTable(x.id);
                  exclude([]);
                  setMessage("");
                }}
              >
                <strong>{x.label}</strong>
                <span>
                  {bill.length
                    ? money(bill.reduce((n, o) => n + o.total, 0))
                    : t("Libre")}
                </span>
                {drafts[x.id] && <small>{t("Commande non envoyée")}</small>}
              </button>
            );
          })}
          <button
            className="till-day"
            onClick={() => {
              setMessage("");
              showClosing(true);
            }}
          >
            <Calculator />
            {t("Total de la journée")}
          </button>
        </div>
      ) : (
        <div className="till-table">
          <div className="till-menu">
            <div className="till-tabs">
              {menu.map((s, i) => (
                <button
                  key={i}
                  aria-pressed={section === i}
                  onClick={() => setSection(i)}
                >
                  {t(s.title[0])}
                </button>
              ))}
            </div>
            <div className="till-dishes">
              {menu[section].items.map((i) => {
                const item = state.items[i.id];
                return (
                  <button
                    key={i.id}
                    disabled={!item?.available || frozen}
                    onClick={() =>
                      Number(i.id.slice(-2)) <= 24
                        ? choose(i.id)
                        : change(i.id, 1)
                    }
                  >
                    <b>{dishName(i.id, lang)}</b>
                    <span>
                      {item?.available ? item.price + " ฿" : t("Épuisé")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="till-bill">
            <div className="till-scroll">
              {!!basket.length && (
                <div className="till-new">
                  <h3>{t("À envoyer en cuisine")}</h3>
                  {basket.map(([key, quantity]) => {
                    const { id, codes } = parseLine(key);
                    return (
                      <div className="till-line" key={key}>
                        <div>
                          <b>{dishName(id, lang)}</b>
                          {codes.map((c) => (
                            <small key={c}>{choiceName(c, lang)}</small>
                          ))}
                        </div>
                        <button
                          aria-label={t("Retirer")}
                          disabled={frozen}
                          onClick={() => change(key, -1)}
                        >
                          {quantity > 1 ? (
                            <Minus size={18} />
                          ) : (
                            <Trash2 size={18} />
                          )}
                        </button>
                        <b>{quantity}</b>
                        <button
                          aria-label={t("Ajouter")}
                          disabled={frozen || quantity >= 20}
                          onClick={() => change(key, 1)}
                        >
                          <Plus size={18} />
                        </button>
                        <span>{quantity * shown(key)} ฿</span>
                      </div>
                    );
                  })}
                  <input
                    aria-label={t("Note pour la cuisine")}
                    placeholder={t("Note pour la cuisine")}
                    maxLength={200}
                    value={draft.note}
                    disabled={frozen}
                    onChange={(e) =>
                      save(table.id, { ...draft, note: e.target.value })
                    }
                  />
                  <button
                    className="sb-primary till-big"
                    disabled={busy}
                    onClick={send}
                  >
                    {busy
                      ? t("Envoi…")
                      : draft.request
                        ? t("Réessayer")
                        : t("Envoyer en cuisine")}{" "}
                    · {basketTotal} ฿
                  </button>
                </div>
              )}
              {open.map((o) => (
                <div className="till-order" key={o.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!excluded.includes(o.id)}
                      onChange={() =>
                        exclude(
                          excluded.includes(o.id)
                            ? excluded.filter((x) => x !== o.id)
                            : [...excluded, o.id],
                        )
                      }
                    />
                    <b>
                      {t("Commande")} {o.id}
                    </b>
                    <span>{money(o.total)}</span>
                  </label>
                  {o.lines.map((l, i) => (
                    <p key={i}>
                      {l.quantity} × {dishName(l.item, lang)}
                      {l.options.length
                        ? " · " +
                          l.options.map((c) => choiceName(c, lang)).join(", ")
                        : ""}
                    </p>
                  ))}
                  {o.note && (
                    <p>
                      {t("Note ·")} {o.note}
                    </p>
                  )}
                  {o.state === "needs_review" && (
                    <p role="alert">{t("Ticket cuisine à vérifier")}</p>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => setCorrecting({ action: "void", id: o.id })}
                  >
                    {t("Annuler la commande")}
                  </button>
                </div>
              ))}
              {!open.length && !basket.length && (
                <p className="till-hint">
                  {t("Touche un plat pour commencer la commande.")}
                </p>
              )}
            </div>
            {!!open.length && (
              <div className="till-foot">
                <button
                  className="sb-outline"
                  disabled={!chosen.length}
                  onClick={() => print(receipt(table.label, chosen))}
                >
                  <Printer size={18} />
                  {t("Addition")}
                </button>
                <button
                  className="sb-primary till-big"
                  disabled={!chosen.length || !!basket.length || busy}
                  onClick={() => {
                    setMessage("");
                    pay(true);
                  }}
                >
                  {t("Encaisser")} · {money(due)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {closing && (
        <Dialog
          title={t("Total de la journée")}
          close={() => showClosing(false)}
        >
          <p className="till-total">
            {money(live(state.payments).reduce((n, p) => n + p.total, 0))}
          </p>
          {offline && (
            <p role="alert">
              {t(
                "Pas de connexion Internet. Les montants peuvent ne pas être à jour.",
              )}
            </p>
          )}
          <div className="till-sums">
            {(
              [
                ["cash", "Espèces"],
                ["card", "Carte"],
                ["promptpay", "PromptPay"],
              ] as const
            ).map(([method, label]) => (
              <p key={method}>
                {t(label)} <b>{money(paidWith(state.payments, method))}</b>
              </p>
            ))}
            <p>
              {t("Paiements")} <b>{live(state.payments).length}</b>
            </p>
            {!!state.orders.length && (
              <p role="alert">
                {t("Pas encore payé")}{" "}
                <b>{money(state.orders.reduce((n, o) => n + o.total, 0))}</b>
              </p>
            )}
          </div>
          <div className="till-sums">
            {soldDishes(state.payments).map(([id, quantity]) => (
              <p key={id}>
                {lang === "th" ? dishName(id, "th") : kitchenName(id)}{" "}
                <b>{quantity}</b>
              </p>
            ))}
          </div>
          <button
            className="sb-primary till-big"
            onClick={() => print(dayReport(state))}
          >
            <Printer />
            {t("Imprimer le total")}
          </button>
          {message && <p role="status">{t(message)}</p>}
        </Dialog>
      )}
      {choosing && (
        <Options
          id={choosing}
          price={state.items[choosing]?.price ?? 0}
          close={() => choose(null)}
          add={(codes) => {
            change([choosing, ...codes].join(":"), 1);
            choose(null);
          }}
        />
      )}
      {paying && table && (
        <Pay
          table={table}
          orders={chosen}
          close={() => pay(false)}
          done={async (id) => {
            pay(false);
            exclude([]);
            setPaid(id);
            await refresh();
          }}
        />
      )}
      {correcting && (
        <Dialog
          title={t(
            correcting.action === "void"
              ? "Annuler la commande"
              : "Annuler le paiement",
          )}
          close={() => setCorrecting(null)}
        >
          <p>
            {t(
              correcting.action === "void"
                ? "Pourquoi annuler cette commande ? Préviens aussi la cuisine."
                : "Pourquoi annuler ce paiement ? L’addition sera rouverte.",
            )}
          </p>
          <div className="till-options">
            {causes[correcting.action].map((cause) => (
              <button type="button" key={cause} onClick={() => correct(cause)}>
                {t(cause)}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {paid !== null && (
        <Dialog title={t("Paiement enregistré")} close={() => setPaid(null)}>
          {payment && (
            <>
              <p className="till-total">{money(payment.total)}</p>
              {payment.received > payment.total && (
                <p className="till-change">
                  {t("À rendre")}{" "}
                  <b>{money(payment.received - payment.total)}</b>
                </p>
              )}
              <button
                className="sb-primary till-big"
                onClick={() => {
                  print(receiptOf(payment));
                }}
              >
                <Printer />
                {t("Imprimer le reçu")}
              </button>
              {message && <p role="status">{t(message)}</p>}
            </>
          )}
          <button
            className="sb-outline till-big"
            onClick={() => {
              setPaid(null);
              setTable(null);
              setMessage("");
            }}
          >
            {t("Terminé")}
          </button>
        </Dialog>
      )}
    </div>
  );
}
