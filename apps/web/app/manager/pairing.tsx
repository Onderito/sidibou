"use client";
import { useState, useEffect } from "react";
import { useLang } from "./lang";
import { installationCode, pairingAction, queueAction } from "./actions";

function Installer() {
  const { t } = useLang();
  const [invite, setInvite] = useState<{
    code: string;
    expires: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!invite) return;
    const timer = setTimeout(
      () => {
        setInvite(null);
        setError(t("Code expiré. Vous pouvez en générer un nouveau."));
      },
      Math.max(0, invite.expires - Date.now()),
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a language change must not restart the timer
  }, [invite]);
  return (
    <div className="sb-stack">
      <p>
        {t("Sur la caisse, ouvrez")}{" "}
        <a href="/install" target="_blank" rel="noopener noreferrer">
          <strong>/install</strong>
        </a>{" "}
        {t("et saisissez le code de téléchargement.")}
      </p>
      <button
        type="button"
        className="sb-outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const value = await installationCode().catch(() => null);
          setBusy(false);
          setInvite(value);
          setError(
            value
              ? ""
              : t("Code indisponible. Vérifiez votre connexion à Manager."),
          );
        }}
      >
        {busy ? t("Création…") : t("Obtenir un code de téléchargement")}
      </button>
      <div role="status">
        {invite ? (
          <>
            <strong style={{ fontSize: 24, letterSpacing: 2 }}>
              {invite.code.match(/.{4}/g)?.join(" ")}
            </strong>
            <p>
              {t("Valable jusqu’à")}{" "}
              {new Date(invite.expires).toLocaleTimeString("fr-FR", {
                timeZone: "Asia/Bangkok",
              })}{" "}
              {t(
                "à Phuket. À partager uniquement avec la personne qui installe la caisse.",
              )}
            </p>
          </>
        ) : (
          error
        )}
      </div>
    </div>
  );
}

export default function Pairing() {
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [devices, setDevices] = useState<
    { code: string; connected: boolean; prints: boolean }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const normalized = code.replace(/[ -]/g, "").toUpperCase();
  async function run(
    action: "approve" | "revoke" | "list" | "print_on" | "print_off",
    value = "",
  ) {
    if (busy) return;
    setBusy(true);
    const rows = await pairingAction(action, value).catch(() => null);
    setBusy(false);
    if (!rows) {
      setMessage(
        t("Opération non confirmée. Actualisez la liste ou reconnectez-vous."),
      );
      return;
    }
    setDevices(rows);
    if (action === "approve") setCode("");
    setMessage(
      action === "approve"
        ? t(
            "Code accepté. La caisse se connecte toute seule en quelques secondes, puis touchez « Actualiser ».",
          )
        : action === "print_on"
          ? t(
              "Impression activée. Sur la caisse, touchez « Démarrer l’impression automatique ».",
            )
          : action === "print_off"
            ? t("Impression désactivée. Les commandes QR restent en attente.")
            : action === "revoke"
              ? t("Accès retiré.")
              : rows.length
                ? t("Liste actualisée.")
                : t("Aucun jumelage actif."),
    );
  }
  async function startPrinting(value: string) {
    if (busy) return;
    setBusy(true);
    const queue = await queueAction("waiting", null).catch(() => null);
    if (!queue) {
      setBusy(false);
      setMessage(t("File d’attente illisible. Réessayez."));
      return;
    }
    if (
      queue.count &&
      confirm(
        queue.count +
          " " +
          t(
            "ancienne(s) commande(s) en attente. OK : les écarter sans les imprimer. Annuler : les garder, elles sortiront en cuisine.",
          ),
      ) &&
      !(await queueAction("dismiss", queue.last).catch(() => null))
    ) {
      setBusy(false);
      setMessage(t("Anciennes commandes non écartées. Réessayez."));
      return;
    }
    setBusy(false);
    if (confirm(t("Activer l’impression automatique en cuisine ?")))
      await run("print_on", value);
  }
  return (
    <section className="sb-card sb-stack">
      <h3>{t("Caisse Android")}</h3>
      <Installer />
      <h4>{t("Jumeler la caisse")}</h4>
      <p>
        {t(
          "Autorisez uniquement le code affiché par Sidi Bou Connect sur votre caisse. L’impression s’active ensuite séparément.",
        )}
      </p>
      <form
        className="sb-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^[0-9A-F]{16}$/.test(normalized))
            void run("approve", normalized);
        }}
      >
        <label>
          {t("Code de jumelage")}
          <input
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX XXXX XXXX XXXX"
            maxLength={19}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button
          className="sb-primary"
          disabled={busy || !/^[0-9A-F]{16}$/.test(normalized)}
        >
          {t("Accepter la caisse")}
        </button>
      </form>
      <button
        className="sb-outline"
        disabled={busy}
        onClick={() => run("list")}
      >
        {devices.length ? t("Actualiser") : t("Afficher ma caisse")}
      </button>
      <div role="status">{busy ? t("Vérification…") : message}</div>
      {devices.map((d) => (
        <div className="sb-stack" key={d.code}>
          <strong>
            {d.code.match(/.{4}/g)?.join(" ")} ·{" "}
            {!d.connected
              ? t("En attente de connexion")
              : d.prints
                ? t("Impression activée")
                : t("Connectée")}
          </strong>
          {d.connected && (
            <button
              className={d.prints ? "sb-outline" : "sb-primary"}
              disabled={busy}
              onClick={() =>
                d.prints
                  ? confirm(t("Arrêter l’impression des commandes QR ?")) &&
                    void run("print_off", d.code)
                  : void startPrinting(d.code)
              }
            >
              {d.prints
                ? t("Désactiver l’impression")
                : t("Activer l’impression")}
            </button>
          )}
          <button
            className="sb-outline"
            disabled={busy}
            onClick={() => {
              if (confirm(t("Retirer l’accès de cette caisse aux tickets ?")))
                void run("revoke", d.code);
            }}
          >
            {t("Retirer l’accès")}
          </button>
        </div>
      ))}
    </section>
  );
}
