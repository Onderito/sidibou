import { Suspense } from "react";
import { login, logout, readDashboard } from "./actions";
import Dashboard from "./dashboard";
import { sample } from "./model";
import "./manager.css";

export const metadata = {
  title: "Sidi Bou · Gestion",
  robots: { index: false, follow: false },
};

async function Journal({ searchParams }: PageProps<"/manager">) {
  const params = await searchParams;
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
      <div className="sb-login">
        <div className="sb-cover" />
        <div className="sb-stack">
          <h1>Sidi Bou</h1>
          {data === null ? (
            <form action={login} className="sb-stack">
              <h3>Accès privé</h3>
              <label>
                Adresse e-mail
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                />
              </label>
              <label>
                Mot de passe
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              {params.error && (
                <p role="alert">
                  Connexion impossible. Vérifie tes identifiants.
                </p>
              )}
              <button className="sb-primary">Se connecter</button>
            </form>
          ) : (
            <form action={logout}>
              <p role="alert">
                Accès indisponible. Vérifie ta connexion et tes droits.
              </p>
              <button>Se déconnecter</button>
            </form>
          )}
          <a href="?demo=1">Explorer la démo</a>
        </div>
      </div>
    );
  return (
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
  );
}

export default function Manager(props: PageProps<"/manager">) {
  return (
    <div className="sb-manager">
      <Suspense fallback={<p>Ouverture du journal…</p>}>
        <Journal {...props} />
      </Suspense>
    </div>
  );
}
