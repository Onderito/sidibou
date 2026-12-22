import { Suspense } from "react";
import { login, logout, readDashboard } from "./actions";
import Dashboard from "./dashboard";
import { sample } from "./model";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Flags, Language } from "./lang";
import { BackToTill } from "../caisse/in-app";
import { translate, type Lang } from "./translate";
import "./manager.css";

export const metadata = {
  title: "Sidi Bou · Gestion",
  robots: { index: false, follow: false },
};

async function Journal({ searchParams }: PageProps<"/manager">) {
  const params = await searchParams;
  await connection();
  const lang: Lang =
    (await cookies()).get("sb_lang")?.value === "th" ? "th" : "fr";
  const t = (text: string) => translate(lang, text);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const day =
    typeof params.day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.day) &&
    params.day <= today &&
    Number.isFinite(Date.parse(params.day)) &&
    new Date(params.day).toISOString().startsWith(params.day)
      ? params.day
      : today;
  const demo = params.demo === "1";
  const data = demo ? sample(day) : await readDashboard(day);
  if (!data)
    return (
      <Language lang={lang}>
        <BackToTill />
        <div className="sb-login">
          <div className="sb-cover" />
          <div className="sb-stack">
            <div className="sb-row">
              <h1>Sidi Bou</h1>
              <Flags />
            </div>
            {data === null ? (
              <form action={login} className="sb-stack">
                <h3>{t("Accès privé")}</h3>
                <label>
                  {t("Adresse e-mail")}
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  {t("Mot de passe")}
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                {params.error && (
                  <p role="alert">
                    {t("Connexion impossible. Vérifie tes identifiants.")}
                  </p>
                )}
                <button className="sb-primary">{t("Se connecter")}</button>
                <p>{t("Tu resteras connecté sur cet appareil.")}</p>
              </form>
            ) : (
              <form action={logout}>
                <p role="alert">
                  {t("Accès indisponible. Vérifie ta connexion et tes droits.")}
                </p>
                <a className="sb-primary" href="/manager">
                  {t("Réessayer")}
                </a>{" "}
                <button>{t("Se déconnecter")}</button>
              </form>
            )}
            <a href="?demo=1">{t("Explorer la démo")}</a>
          </div>
        </div>
      </Language>
    );
  return (
    <Language lang={lang}>
      <BackToTill />
      <Dashboard
        key={
          day +
          String(demo) +
          (params.saved || "") +
          String(
            data.days.find(
              (d: { business_day: string }) => d.business_day === day,
            )?.revision ?? 0,
          )
        }
        day={day}
        today={today}
        data={data}
        demo={demo}
        saved={params.saved === "1"}
      />
    </Language>
  );
}

export default function Manager(props: PageProps<"/manager">) {
  return (
    <div className="sb-manager">
      <Suspense fallback={<p>Sidi Bou…</p>}>
        <Journal {...props} />
      </Suspense>
    </div>
  );
}
