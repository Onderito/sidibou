"use client";
import { useSyncExternalStore } from "react";
import { ArrowLeft } from "lucide-react";
import { useLang } from "../manager/lang";

declare global {
  interface Window {
    SidiBou?: { printReceipt(rows: string): void; settings(): void };
  }
}

const never = () => () => {};
/** True inside the Android app of the till. */
export const useInApp = () =>
  useSyncExternalStore(
    never,
    () => !!window.SidiBou,
    () => false,
  );

export function BackToTill() {
  const { t } = useLang();
  return useInApp() ? (
    <a className="till-back" href="/caisse">
      <ArrowLeft size={20} />
      {t("Retour à la caisse")}
    </a>
  ) : null;
}
