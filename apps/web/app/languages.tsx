"use client";
import { useEffect, useRef } from "react";

/** Same order as the texts of the menu. */
export const languages = [
  { code: "fr", name: "Français" },
  { code: "en", name: "English" },
  { code: "ar", name: "العربية" },
  { code: "th", name: "ไทย" },
];
/** French, Arabic and Thai first, as asked by the restaurant. */
const order = [0, 2, 3, 1];

export function Languages({ choose }: { choose: (lang: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      className="languages"
      dir="ltr"
      aria-label="Langue · اللغة · ภาษา · Language"
      onCancel={(event) => event.preventDefault()}
    >
      <strong>Sidi Bou</strong>
      {order.map((i) => (
        <button
          key={i}
          type="button"
          lang={languages[i].code}
          onClick={() => choose(i)}
        >
          {languages[i].name}
        </button>
      ))}
    </dialog>
  );
}
