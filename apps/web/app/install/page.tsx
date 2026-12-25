import { Suspense } from "react";
import { Download } from "lucide-react";
import release from "./release.json";
import css from "./page.module.css";

export const metadata = {
  title: "Installer Sidi Bou",
  robots: { index: false, follow: false },
};

async function Notice({ searchParams }: PageProps<"/install">) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className={css.error}>
      Téléchargement indisponible. Réessaie dans quelques minutes.
    </p>
  );
}
export default function Install(props: PageProps<"/install">) {
  return (
    <main className={css.card}>
      <div className={css.cover}>
        <span>Sidi Bou</span>Caisse
      </div>
      <div className={css.content}>
        <h1>Installer l’application</h1>
        <p>À ouvrir sur la caisse du restaurant.</p>
        <Suspense fallback={null}>
          <Notice {...props} />
        </Suspense>
        {/* A plain link: this is a file, not a page. */}
        <a className={css.download} href="/install/download" download>
          <Download size={24} />
          Télécharger · ดาวน์โหลด
        </a>
        <ol>
          <li>
            Ouvre le fichier téléchargé, touche <strong>Installer</strong>, puis{" "}
            <strong>Ouvrir</strong>.
          </li>
          <li>
            Touche <strong>Imprimer un test</strong>, puis{" "}
            <strong>Connecter la caisse au restaurant</strong>.
          </li>
          <li>
            Envoie le code affiché au responsable. Quand c’est accepté, touche{" "}
            <strong>Démarrer l’impression automatique</strong>.
          </li>
        </ol>
        <p>
          Version {release.version} ·{" "}
          {(release.bytes / 1000000).toFixed(1).replace(".", ",")} Mo
        </p>
      </div>
    </main>
  );
}
