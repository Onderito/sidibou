"use client";
import { useState, useEffect } from "react";
import { installationCode, pairingAction } from "./actions";

function Installer() {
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
        setError("Code expiré. Vous pouvez en générer un nouveau.");
      },
      Math.max(0, invite.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [invite]);
  return (
    <div className="sb-stack">
      <p>
        Sur la caisse, ouvrez{" "}
        <a href="/install" target="_blank" rel="noopener noreferrer">
          <strong>/install</strong>
        </a>{" "}
        et saisissez le code de téléchargement.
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
              : "Code indisponible. Vérifiez votre connexion à Manager.",
          );
        }}
      >
        {busy ? "Création…" : "Obtenir un code de téléchargement"}
      </button>
      <div role="status">
        {invite ? (
          <>
            <strong style={{ fontSize: 24, letterSpacing: 2 }}>
              {invite.code.match(/.{4}/g)?.join(" ")}
            </strong>
            <p>
              Valable jusqu’à{" "}
              {new Date(invite.expires).toLocaleTimeString("fr-FR", {
                timeZone: "Asia/Bangkok",
              })}{" "}
              à Phuket. À partager uniquement avec la personne qui installe la
              caisse.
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
  const [code, setCode] = useState("");
  const [devices, setDevices] = useState<
    { code: string; connected: boolean }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const normalized = code.replace(/[ -]/g, "").toUpperCase();
  async function run(action: "approve" | "revoke" | "list", value = "") {
    if (busy) return;
    setBusy(true);
    const rows = await pairingAction(action, value).catch(() => null);
    setBusy(false);
    if (!rows) {
      setMessage(
        "Opération non confirmée. Actualisez la liste ou reconnectez-vous.",
      );
      return;
    }
    setDevices(rows);
    if (action === "approve") setCode("");
    setMessage(
      action === "approve"
        ? "Sur la caisse, touchez « Vérifier la connexion » dans les 10 minutes."
        : action === "revoke"
          ? "Accès retiré."
          : rows.length
            ? "Liste actualisée."
            : "Aucun jumelage actif.",
    );
  }
  return (
    <section className="sb-card sb-stack">
      <h3>Caisse Android</h3>
      <Installer />
      <h4>Jumeler la caisse</h4>
      <p>
        Autorisez uniquement le code affiché par Sidi Bou Connect sur votre
        caisse. Cet accès permet de lire les tickets en attente.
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
          Code de jumelage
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
          Autoriser la lecture
        </button>
      </form>
      <button
        className="sb-outline"
        disabled={busy}
        onClick={() => run("list")}
      >
        Afficher les jumelages
      </button>
      <div role="status">{busy ? "Vérification…" : message}</div>
      {devices.map((d) => (
        <div className="sb-stack" key={d.code}>
          <strong>
            {d.code.match(/.{4}/g)?.join(" ")} ·{" "}
            {d.connected ? "Jumelé" : "En attente"}
          </strong>
          <button
            className="sb-outline"
            disabled={busy}
            onClick={() => {
              if (confirm("Retirer l’accès de cette caisse aux tickets ?"))
                void run("revoke", d.code);
            }}
          >
            Retirer l’accès
          </button>
        </div>
      ))}
    </section>
  );
}
