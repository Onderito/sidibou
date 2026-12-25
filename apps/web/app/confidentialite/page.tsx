import css from "../install/page.module.css";

export const metadata = {
  title: "Sidi Bou · Confidentialité / Privacy",
  description: "Données utilisées par l’application Sidi Bou",
};

export default function Privacy() {
  return (
    <main className={css.card}>
      <div className={css.cover}>
        <span>Sidi Bou</span>Phuket
      </div>
      <div className={css.content}>
        <h1>Confidentialité</h1>
        <p>Application Sidi Bou, 25 décembre 2026.</p>
        <p>
          Sidi Bou est l’outil de caisse du restaurant Sidi Bou à Phuket. Elle
          est réservée à son personnel.
        </p>
        <h2>Données utilisées</h2>
        <ul>
          <li>
            Commandes : table, plats, options, note libre, heure et montant. Le
            nom du client n’est pas demandé.
          </li>
          <li>
            Paiements : montant et mode de paiement. Aucun numéro de carte n’est
            demandé ni enregistré.
          </li>
          <li>
            Caisse : un identifiant technique créé par l’application, pour
            reconnaître la caisse autorisée.
          </li>
          <li>
            Gestion : adresse e-mail et mot de passe du responsable, pour la
            connexion ; recettes, dépenses et photos de factures qu’il ajoute.
          </li>
        </ul>
        <h2>Utilisation et partage</h2>
        <p>
          Ces données servent uniquement à préparer les commandes, encaisser,
          imprimer les tickets et suivre l’activité du restaurant. Elles ne sont
          ni vendues, ni utilisées pour la publicité. Elles sont hébergées par
          nos prestataires Supabase et Vercel, et transmises par connexion
          chiffrée.
        </p>
        <h2>Accès à l’appareil</h2>
        <p>
          L’application utilise l’imprimante USB pour les tickets, les
          notifications pour signaler un problème d’impression et, si le
          responsable le demande, une photo de facture qu’il choisit.
        </p>
        <h2>Suppression et contact</h2>
        <p>
          Désinstaller l’application efface l’identifiant et la connexion
          enregistrés sur l’appareil. Pour consulter ou supprimer d’autres
          données, écrivez à l’adresse de contact indiquée sur la fiche Google
          Play de l’application, ou adressez-vous au restaurant.
        </p>
        <section lang="en">
          <h2>Privacy (English)</h2>
          <p>
            Sidi Bou is the till of the Sidi Bou restaurant in Phuket, for its
            staff only. It processes orders (table, dishes, options, free note,
            time, amount), payments (amount and method, never card numbers), a
            technical identifier for the authorised till, and, for the manager,
            an e-mail address and password used to sign in, takings, expenses
            and invoice photos they add.
          </p>
          <p>
            This data is used only to prepare orders, take payment, print
            tickets and follow the restaurant’s activity. It is not sold or used
            for advertising. It is hosted by our providers Supabase and Vercel
            and sent over encrypted connections. Uninstalling the app erases the
            identifier and sign-in stored on the device. To access or delete
            other data, write to the contact address on the app’s Google Play
            listing, or ask the restaurant.
          </p>
        </section>
      </div>
    </main>
  );
}
