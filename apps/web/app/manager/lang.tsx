"use client";
import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { money, pretty } from "./model";
import { translate, type Lang } from "./translate";

const Context = createContext<Lang>("fr");

export function Language({
  lang,
  children,
}: {
  lang: Lang;
  children: React.ReactNode;
}) {
  return (
    <Context value={lang}>
      <div lang={lang} className="sb-lang-root">
        {children}
      </div>
    </Context>
  );
}

export function useLang() {
  const lang = useContext(Context);
  return {
    lang,
    t: (text: string) => translate(lang, text),
    money: (value: number) => money(value, lang),
    pretty: (day: string, short = false) => pretty(day, short, lang),
  };
}

// Drawn flags: some browsers show emoji flags as two letters.
export function Flags({ path = "/manager" }: { path?: string }) {
  const lang = useContext(Context);
  const router = useRouter();
  const choose = (value: Lang) => {
    document.cookie =
      "sb_lang=" +
      value +
      "; path=" +
      path +
      "; max-age=34560000; samesite=lax";
    router.refresh();
  };
  return (
    <div className="sb-flags" role="group" aria-label="Langue · ภาษา">
      <button
        type="button"
        aria-label="Français"
        aria-pressed={lang === "fr"}
        onClick={() => choose("fr")}
      >
        <svg viewBox="0 0 30 20" aria-hidden="true">
          <path fill="#fff" d="M0 0h30v20H0z" />
          <path fill="#000091" d="M0 0h10v20H0z" />
          <path fill="#e1000f" d="M20 0h10v20H20z" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="ไทย"
        aria-pressed={lang === "th"}
        onClick={() => choose("th")}
      >
        <svg viewBox="0 0 30 20" aria-hidden="true">
          <path fill="#a51931" d="M0 0h30v20H0z" />
          <path fill="#f4f5f8" d="M0 3.33h30v13.34H0z" />
          <path fill="#2d2a4a" d="M0 6.67h30v6.66H0z" />
        </svg>
      </button>
    </div>
  );
}
