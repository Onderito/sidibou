"use client";
import { useEffect, useRef, useState } from "react";
import {
  choices,
  extraPrice,
  fee,
  fullOptions,
  sauces,
  extras,
  type Choice,
} from "./options";
export default function Customize({
  item,
  initial,
  lang,
  apply,
  close,
  editing,
  quantity,
}: {
  item: { id: string; name: string[]; price: number };
  initial: Choice[];
  lang: number;
  apply: (c: Choice[]) => boolean;
  close: () => void;
  editing: boolean;
  quantity: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [codes, set] = useState(initial);
  const [limit, showLimit] = useState(false);
  const sauce = codes.find((c) => sauces.includes(c));
  const full = fullOptions(item.id);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
  }, []);
  function toggle(c: Choice) {
    let next = codes.filter((v) => v !== c);
    if (!codes.includes(c)) {
      if (sauces.includes(c)) next = next.filter((v) => !sauces.includes(v));
      next.push(c);
    }
    if (!next.some((v) => sauces.includes(v)))
      next = next.filter((v) => v !== "apart");
    set(next);
    showLimit(false);
  }
  function group(title: string[], keys: Choice[]) {
    return (
      <fieldset>
        <legend>{title[lang]}</legend>
        <div>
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
              {codes.includes(c) ? "✓ " : ""}
              {choices[c][lang]} {fee(c) > 0 && <b dir="ltr">+{fee(c)} ฿</b>}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <dialog
      className="customize"
      aria-labelledby="dish-name"
      ref={ref}
      onClose={close}
    >
      <div className="dish-head">
        <h3 id="dish-name">{item.name[lang]}</h3>
        <button
          aria-label={["Fermer", "Close", "إغلاق", "ปิด"][lang]}
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
      </div>
      {full &&
        group(
          [
            "Sauce · 1 au choix, offerte",
            "Sauce · 1 optional, free",
            "صلصة واحدة مجانًا (اختياري)",
            "ซอส · เลือกได้ 1 อย่าง ฟรี",
          ],
          sauces,
        )}
      {full && group(["Suppléments", "Extras", "إضافات", "เพิ่มเติม"], extras)}
      {group(
        ["Pour la cuisine", "Kitchen requests", "طلبات للمطبخ", "คำขอถึงครัว"],
        sauce ? ["mild", "onion", "apart"] : ["mild", "onion"],
      )}
      {limit && (
        <p role="alert">
          {
            [
              "Maximum 20 par variante et 31 lignes.",
              "Limit of 20 per variant and 31 lines.",
              "الحد الأقصى ٢٠ لكل نوع و٣١ سطرًا.",
              "สูงสุด 20 ต่อแบบ และ 31 รายการ",
            ][lang]
          }
        </p>
      )}
      <button
        type="button"
        className="continue"
        onClick={() => {
          if (!apply([...codes].sort())) showLimit(true);
        }}
      >
        {
          (editing
            ? ["Mettre à jour", "Update", "تحديث", "อัปเดต"]
            : [
                "Ajouter au panier",
                "Add to basket",
                "أضف إلى السلة",
                "เพิ่มลงตะกร้า",
              ])[lang]
        }{" "}
        · {quantity > 1 ? quantity + " × " : ""}
        {item.price + extraPrice(codes)} ฿
      </button>
    </dialog>
  );
}
