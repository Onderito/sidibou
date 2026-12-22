import { Suspense } from "react";
import { cookies } from "next/headers";
import { Language } from "../manager/lang";
import type { Lang } from "../manager/translate";
import Till from "./till";
import "../manager/manager.css";
import "./till.css";

export const metadata = {
  title: "Sidi Bou · Caisse",
  robots: { index: false, follow: false },
};

async function Screen() {
  const lang: Lang =
    (await cookies()).get("sb_lang")?.value === "th" ? "th" : "fr";
  return (
    <Language lang={lang}>
      <Till />
    </Language>
  );
}

export default function Page() {
  return (
    <div className="sb-manager">
      <Suspense fallback={<p className="till-wait">Sidi Bou…</p>}>
        <Screen />
      </Suspense>
    </div>
  );
}
