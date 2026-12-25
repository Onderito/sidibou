"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import banner from "../public/sidi-bou.png";
import Customize from "./customize";
import {
  choices,
  extraPrice,
  fullOptions,
  parseLine,
  validLine,
  type Choice,
} from "./options";
import baseMenu from "./menu.json";
import menuThai from "./manager/menu-th.json";
import { Languages, languages } from "./languages";

type Cart = Record<string, number>;
type Draft = {
  cart: Cart;
  note: string;
  id?: string;
  number?: number;
  prices?: Record<string, number>;
};
const empty: Draft = { cart: {}, note: "" };
const copy = {
  customize: ["Personnaliser", "Customize", "تخصيص", "ปรับแต่ง"],
  edit: ["Modifier", "Edit", "تعديل", "แก้ไข"],
  categories: ["Catégories", "Categories", "الأقسام", "หมวดหมู่"],
  all: ["Toute la carte", "Full menu", "القائمة الكاملة", "เมนูทั้งหมด"],
  scan: [
    "Scannez le QR de votre table pour commander.",
    "Scan the QR code at your table to order.",
    "امسح رمز الطاولة للطلب.",
    "สแกน QR ที่โต๊ะเพื่อสั่งอาหาร",
  ],
  invalid: [
    "Table non reconnue. Demandez le QR au personnel.",
    "Table not found. Ask staff for the QR code.",
    "الطاولة غير معروفة. اطلب الرمز من الموظفين.",
    "ไม่พบโต๊ะนี้ กรุณาขอ QR จากพนักงาน",
  ],
  error: [
    "Connexion impossible. Réessayez.",
    "Connection failed. Try again.",
    "تعذر الاتصال. حاول مرة أخرى.",
    "เชื่อมต่อไม่ได้ กรุณาลองใหม่",
  ],
  sides: [
    "Salade mixte · Slata méchouia · Frites maison",
    "Mixed salad · Grilled salad · Homemade fries",
    "سلطة مشكلة · سلطة مشوية · بطاطس مقلية",
    "สลัดรวม · สลัดผักย่าง · เฟรนช์ฟรายส์โฮมเมด",
  ],
  fries: [
    "Frites maison incluses",
    "Homemade fries included",
    "مع بطاطس مقلية",
    "เสิร์ฟพร้อมเฟรนช์ฟรายส์โฮมเมด",
  ],
  cart: ["Panier", "Basket", "السلة", "ตะกร้า"],
  table: ["Table", "Table", "الطاولة", "โต๊ะ"],
  continue: [
    "Retour à la carte",
    "Back to menu",
    "العودة إلى القائمة",
    "กลับไปที่เมนู",
  ],
  note: [
    "Demande pour la cuisine (transmise telle quelle)",
    "Kitchen note (sent as written)",
    "ملاحظة للمطبخ (ترسل كما هي)",
    "หมายเหตุถึงครัว (ส่งตามที่เขียน)",
  ],
  send: ["Envoyer la commande", "Place order", "إرسال الطلب", "สั่งอาหาร"],
  sending: ["Envoi en cours…", "Sending…", "جارٍ الإرسال…", "กำลังส่ง…"],
  retry: ["Réessayer", "Retry", "إعادة المحاولة", "ลองใหม่"],
  unknown: [
    "Réception à vérifier. Réessayez ici avec le même panier.",
    "Receipt unconfirmed. Retry here with this basket.",
    "لم يتأكد الاستلام. أعد المحاولة بنفس السلة.",
    "ยังไม่ยืนยันการรับออร์เดอร์ กรุณาลองใหม่ด้วยตะกร้าเดิม",
  ],
  changed: [
    "Carte modifiée. Vérifiez avec le personnel.",
    "Menu changed. Please ask staff.",
    "تغيرت القائمة. يرجى سؤال الموظفين.",
    "เมนูมีการเปลี่ยนแปลง กรุณาสอบถามพนักงาน",
  ],
  limit: [
    "Trop de commandes. Patientez une minute.",
    "Too many orders. Wait one minute.",
    "طلبات كثيرة. انتظر دقيقة.",
    "สั่งหลายครั้งเกินไป กรุณารอหนึ่งนาที",
  ],
  success: [
    "Commande enregistrée",
    "Order received",
    "تم تسجيل الطلب",
    "รับออร์เดอร์แล้ว",
  ],
  total: ["Total", "Total", "المجموع", "รวม"],
  add: ["Ajouter", "Add", "إضافة", "เพิ่ม"],
  remove: ["Retirer", "Remove", "إزالة", "ลบ"],
};
const languageKey = "sidibou.language";
function remembered(qr: string) {
  try {
    const [table, value] = (sessionStorage.getItem(languageKey) ?? "").split(
      ":",
    );
    return table === qr && value && languages[Number(value)]
      ? Number(value)
      : null;
  } catch {
    return null;
  }
}
async function call(data: object) {
  const result = await fetch("/api/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) throw result.status;
  return result.json();
}

// Local Wi-Fi previews can use HTTP, where randomUUID may be unavailable.
function requestUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export default function Home() {
  const [catalog, setCatalog] = useState<
    Record<string, { price: number; available: boolean }>
  >({});
  const sections = baseMenu.map((s) => ({
    ...s,
    items: s.items.map((i) => ({
      ...i,
      name: [...i.name, menuThai[i.id as keyof typeof menuThai] ?? i.name[1]],
      price: catalog[i.id]?.price ?? i.price,
    })),
  }));
  const items = sections.flatMap((s) =>
    s.items.map((item) => ({ ...item, title: s.title })),
  );
  const [lang, setLang] = useState(0);
  const [asking, ask] = useState(false);
  const t = (key: keyof typeof copy) => copy[key][lang];
  const [draft, setDraft] = useState<Draft>(empty);
  const [token, setToken] = useState("");
  const [table, setTable] = useState("");
  const [problem, setProblem] = useState<"scan" | "invalid" | "error" | null>(
    "scan",
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<
    "unknown" | "changed" | "limit" | "invalid" | null
  >(null);
  const basket = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const { cart, note, id } = draft;
  const [custom, setCustom] = useState<{
    key: string;
    editing: boolean;
  } | null>(null);
  const target = custom
    ? items.find((it) => it.id === parseLine(custom.key).id)
    : null;
  const selected = Object.keys(cart).flatMap((key) => {
    const { id: itemId, codes } = parseLine(key);
    const item = items.find((it) => it.id === itemId);
    return item && validLine(key)
      ? [
          {
            ...item,
            key,
            codes,
            price: draft.prices?.[key] ?? item.price + extraPrice(codes),
          },
        ]
      : [];
  });
  const total = selected.reduce(
    (sum, item) => sum + item.price * cart[item.key],
    0,
  );
  const count = selected.reduce((sum, item) => sum + cart[item.key], 0);
  function customize(codes: Choice[]) {
    if (!custom || !target || id || lock.current) return false;
    const updated = { ...cart };
    const qty = custom.editing ? cart[custom.key] : 1;
    if (custom.editing) delete updated[custom.key];
    const key = [target.id, ...codes].join(":");
    updated[key] = (updated[key] ?? 0) + qty;
    if (updated[key] > 20 || Object.keys(updated).length > 31) return false;
    save({ cart: updated, note });
    setCustom(null);
    setFailure(null);
    return true;
  }
  useEffect(() => {
    const qr =
      new URLSearchParams(location.hash.slice(1)).get("table") ??
      new URLSearchParams(location.search).get("table") ??
      "";
    let active = true;
    async function load() {
      await Promise.resolve();
      if (!active) return;
      setToken(qr);
      // Asked once per scan: a reload of the same page keeps the choice.
      const chosen = remembered(qr);
      if (chosen !== null) setLang(chosen);
      else if (qr) ask(true);
      try {
        const saved = sessionStorage.getItem("basket:" + qr);
        if (saved) setDraft(JSON.parse(saved));
      } catch {}
      if (!qr) return;
      try {
        const result = await call({ action: "table", token: qr });
        if (active) {
          setCatalog(result.catalog ?? {});
          setTable(result.table);
          setProblem(null);
        }
      } catch (error) {
        if (active)
          setProblem(error === 404 || error === 400 ? "invalid" : "error");
      }
    }
    load();
    const rescan = () => {
      try {
        sessionStorage.removeItem(languageKey);
      } catch {}
      location.reload();
    };
    window.addEventListener("hashchange", rescan);
    return () => {
      window.removeEventListener("hashchange", rescan);
      active = false;
    };
  }, []);
  function speak(value: number) {
    setLang(value);
    ask(false);
    try {
      sessionStorage.setItem(languageKey, token + ":" + value);
    } catch {}
  }
  function save(next: Draft) {
    setDraft(next);
    try {
      sessionStorage.setItem("basket:" + token, JSON.stringify(next));
    } catch {}
  }
  function change(item: string, delta: number) {
    if (id || lock.current) return;
    const updated = { ...cart, [item]: (cart[item] ?? 0) + delta };
    if (updated[item] <= 0) delete updated[item];
    if (!Object.keys(updated).length) basket.current?.close();
    save({ cart: updated, note });
    setFailure(null);
  }
  function controls(item: string, name: string, fromMenu = false) {
    const baseId = parseLine(item).id;
    const variants = selected.filter((v) => v.id === baseId);
    const qty = fromMenu
      ? variants.reduce((sum, v) => sum + cart[v.key], 0)
      : (cart[item] ?? 0);
    const many = fromMenu && variants.some((v) => v.codes.length);
    return (
      <div className="quantity">
        {qty > 0 && (
          <>
            <button
              disabled={!!id}
              onClick={() =>
                many ? basket.current?.showModal() : change(item, -1)
              }
              aria-label={(many ? t("edit") : t("remove")) + " " + name}
            >
              {many ? "…" : "−"}
            </button>
            <span>{qty}</span>
          </>
        )}
        <button
          disabled={
            !!id ||
            (!(fromMenu && fullOptions(item)) && (cart[item] ?? 0) >= 20) ||
            catalog[baseId]?.available === false ||
            (!cart[item] && selected.length >= 31)
          }
          onClick={() =>
            fromMenu && fullOptions(item)
              ? setCustom({ key: item, editing: false })
              : change(item, 1)
          }
          aria-label={t("add") + " " + name}
        >
          +
        </button>
      </div>
    );
  }
  async function submit() {
    if (!table || !count || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure(null);
    const requestId = id ?? requestUuid();
    const prices = Object.fromEntries(
      selected.map((item) => [item.key, item.price]),
    );
    save({ cart, note, id: requestId, prices });
    try {
      const result = await call({
        action: "order",
        token,
        cart,
        prices,
        note,
        id: requestId,
      });
      if (!Number.isSafeInteger(result.number)) throw Error();
      save({ ...empty, number: result.number });
    } catch (error) {
      if ([409, 429, 404].includes(Number(error))) {
        save({ cart, note });
        setFailure(
          error === 429 ? "limit" : error === 404 ? "invalid" : "changed",
        );
      } else setFailure("unknown");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <main lang={languages[lang].code} dir={lang === 2 ? "rtl" : "ltr"}>
      {asking && <Languages choose={speak} />}
      <header>
        <h1>
          <Image
            src={banner}
            alt="Sidi Bou — Tunisian Kitchen & Grill"
            sizes="(max-width: 1080px) 100vw, 1080px"
            preload
          />
        </h1>
      </header>
      <nav aria-label={t("categories")}>
        <select
          aria-label={t("categories")}
          value=""
          onChange={(event) =>
            document.getElementById(event.target.value)?.scrollIntoView()
          }
        >
          <option value="" disabled>
            {t("categories")}
          </option>
          {sections.map((s, i) => (
            <option key={i} value={"section-" + i}>
              {s.title[lang]}
            </option>
          ))}
        </select>
        {table && (
          <strong>
            {t("table")} {table}
          </strong>
        )}
        <select
          aria-label="Langue / Language / اللغة / ภาษา"
          value={lang}
          onChange={(event) => speak(Number(event.target.value))}
        >
          {languages.map((l, i) => (
            <option key={l.code} value={i}>
              {l.name}
            </option>
          ))}
        </select>
      </nav>
      {problem && (
        <div className="notice">
          {t(problem)}{" "}
          {problem === "error" && (
            <button onClick={() => location.reload()}>{t("retry")}</button>
          )}
        </div>
      )}
      {draft.number && (
        <p role="status" className="notice">
          {t("success")} № {draft.number}
        </p>
      )}
      <div className="menu">
        {sections.map(({ title, items }, index) => (
          <section key={index} id={"section-" + index}>
            <h2>{title[lang]}</h2>
            {index === 2 && <p className="side">{t("fries")}</p>}
            {index === 3 && <p className="side">{t("sides")}</p>}
            {items.map((item) => (
              <div key={item.id} className="dish">
                <strong>
                  <span>
                    {item.name[lang]}
                    {Number(item.id.slice(-2)) <= 24 && (
                      <button
                        className="tune"
                        disabled={!!id || catalog[item.id]?.available === false}
                        onClick={() =>
                          setCustom({ key: item.id, editing: false })
                        }
                      >
                        {t("customize")}
                      </button>
                    )}
                  </span>
                </strong>
                <span className="price" dir="ltr">
                  {catalog[item.id]?.available === false
                    ? ["Épuisé", "Sold out", "نفد", "หมด"][lang]
                    : item.price + " ฿"}
                </span>
                {controls(item.id, item.name[lang], true)}
              </div>
            ))}
          </section>
        ))}
      </div>
      {count > 0 && (
        <button className="basket" onClick={() => basket.current?.showModal()}>
          <span>
            {t("cart")} · {count}
          </span>
          <span>{total} ฿</span>
        </button>
      )}
      <dialog ref={basket} aria-labelledby="basket-title">
        <h2 id="basket-title">
          {draft.number ? t("success") + " № " + draft.number : t("cart")}
        </h2>
        {table && (
          <p>
            {t("table")} {table}
          </p>
        )}
        {selected.map((item) => (
          <div className="row" key={item.key}>
            <span>
              <small>{item.title[lang]}</small>
              {item.name[lang]}
              {item.codes.length > 0 && (
                <small>
                  {item.codes.map((c) => choices[c][lang]).join(" · ")}
                </small>
              )}
              <b>{cart[item.key] * item.price} ฿</b>
              {Number(item.id.slice(-2)) <= 24 && (
                <button
                  className="tune"
                  disabled={!!id}
                  onClick={() => setCustom({ key: item.key, editing: true })}
                >
                  {t("edit")}
                </button>
              )}
            </span>
            {controls(item.key, item.name[lang])}
          </div>
        ))}
        {count > 0 && (
          <>
            <div className="row">
              <strong>{t("total")}</strong>
              <strong>{total} ฿</strong>
            </div>
            <label>
              {t("note")}
              <textarea
                maxLength={200}
                disabled={!!id}
                value={note}
                onChange={(e) => save({ cart, note: e.target.value })}
              />
            </label>
            {problem && <p>{t(problem)}</p>}
            {failure && <p role="alert">{t(failure)}</p>}
            {table && (
              <button
                className="continue"
                disabled={
                  busy ||
                  (!id &&
                    selected.some(
                      (item) => catalog[item.id]?.available === false,
                    ))
                }
                onClick={submit}
              >
                {t(busy ? "sending" : id ? "retry" : "send")} · {total} ฿
              </button>
            )}
          </>
        )}
        <button className="back" onClick={() => basket.current?.close()}>
          {t("continue")}
        </button>
      </dialog>
      {custom && target && (
        <Customize
          item={target}
          initial={parseLine(custom.key).codes}
          lang={lang}
          editing={custom.editing}
          quantity={custom.editing ? cart[custom.key] : 1}
          apply={customize}
          close={() => setCustom(null)}
        />
      )}
    </main>
  );
}
