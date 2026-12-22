import { thai } from "./thai";

export type Lang = "fr" | "th";
/** French is the source text, so a missing translation stays readable. */
export const translate = (lang: Lang, text: string) =>
  lang === "th" ? (thai[text] ?? text) : text;
