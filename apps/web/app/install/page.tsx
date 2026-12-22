import { Suspense } from "react";
import { Download, ShieldCheck } from "lucide-react";
import release from "./release.json";
import css from "./page.module.css";

export const metadata = {
  title: "Installer Sidi Bou Connect",
  robots: { index: false, follow: false },
};

async function Notice({ searchParams }: PageProps<"/install">) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className={css.error}>
      {error === "file"
        ? "Téléchargement indisponible. Réessayez dans quelques minutes."
        : "Code incorrect ou expiré. Demandez un nouveau code au responsable."}
    </p>
  );
}
export default function Install(props: PageProps<"/install">) {
  return (
    <main className={css.card}>
      <div className={css.cover}>
        <span>Sidi Bou</span>Connect
      </div>
      <div className={css.content}>
        <small>CAISSE SUNMI · ANDROID 13 ET PLUS</small>
        <h1>Installer l’application</h1>
        <p>
          Version de test {release.version} ·{" "}
          {(release.bytes / 1000000).toFixed(1).replace(".", ",")} Mo
        </p>
        <form method="post" action="/install/download" autoComplete="off">
          <label htmlFor="code">Code de téléchargement</label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            placeholder="0000 0000 0000"
            required
            maxLength={14}
            pattern="[0-9]{4} ?[0-9]{4} ?[0-9]{4}"
            aria-describedby="hint"
          />
          <p id="hint">
            Le responsable génère les 12 chiffres dans Manager → Paramètres →
            Caisse Android.
          </p>
          <Suspense fallback={null}>
            <Notice {...props} />
          </Suspense>
          <button>
            <Download size={20} />
            Télécharger Sidi Bou Connect
          </button>
        </form>
        <h2>
          <ShieldCheck size={22} />
          Après le téléchargement
        </h2>
        <ol>
          <li>
            Ouvrez <strong>{release.file}</strong> dans Téléchargements, puis
            touchez <strong>Installer</strong>.
          </li>
          <li>
            Ouvrez l’application et touchez <strong>Imprimer un test</strong>.
            Si Android demande l’accès à l’imprimante, touchez{" "}
            <strong>OK</strong>.
          </li>
          <li>
            Si le ticket sort, touchez{" "}
            <strong>Connecter la caisse au restaurant</strong> et envoyez le
            code affiché au responsable.
          </li>
          <li>
            Une fois le code accepté, touchez{" "}
            <strong>Démarrer l’impression automatique</strong>.
          </li>
        </ol>
        <aside>
          Si la caisse bloque l’installation, contactez son fournisseur. Faites
          les essais papier hors service.
        </aside>
      </div>
    </main>
  );
}
