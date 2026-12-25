"use client";
import { useEffect, useRef, useState } from "react";
import { useLang } from "./lang";
import { pairingAction, queueAction } from "./actions";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

function Installer() {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  return (
    <div className="sb-stack">
      <p>{t("Ouvrez ce lien sur la caisse pour installer l’application :")}</p>
      <button
        type="button"
        className="sb-outline"
        onClick={async () => {
          await navigator.clipboard
            .writeText(location.origin + "/install")
            .then(() => setCopied(true))
            .catch(() => window.open("/install"));
        }}
      >
        {copied ? t("Lien copié") : t("Copier le lien d’installation")}
      </button>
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
    action: "revoke" | "list" | "print_on" | "print_off",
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
    setMessage(
      action === "print_on"
        ? t(
            "Caisse activée. Sur la caisse, touchez « Démarrer l’impression automatique ».",
          )
        : action === "print_off"
          ? t("Caisse désactivée. Les commandes QR restent en attente.")
          : action === "revoke"
            ? t("Accès retiré.")
            : rows.length
              ? t("Liste actualisée.")
              : t("Aucun jumelage actif."),
    );
  }
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  /** One press: accept the code, wait for the till, then activate it. */
  async function activate(value: string) {
    if (busy) return;
    setBusy(true);
    const stop = (text: string) => {
      setBusy(false);
      setMessage(t(text));
    };
    const failed =
      "Opération non confirmée. Actualisez la liste ou reconnectez-vous.";
    if (!(await settleQueue())) return setBusy(false);
    let rows = await pairingAction("approve", value).catch(() => null);
    if (!rows) return stop(failed);
    setMessage(t("Code accepté. Connexion de la caisse…"));
    let tries = 60;
    while (!rows?.some((d) => d.code === value && d.connected)) {
      if (!alive.current) return;
      if (!tries--) {
        if (rows) setDevices(rows);
        return stop(
          "La caisse ne répond pas. Vérifiez le code et qu’il est toujours affiché sur la caisse, puis recommencez.",
        );
      }
      await wait(3000);
      rows = await pairingAction("list", "").catch(() => null);
    }
    for (const old of rows.filter((d) => d.prints && d.code !== value)) {
      if (
        !confirm(
          t(
            "Une autre caisse est déjà active. La remplacer par celle-ci ? L’ancienne n’imprimera plus.",
          ),
        )
      ) {
        setDevices(rows);
        return stop("Caisse connectée, mais pas activée.");
      }
      if (!(await pairingAction("print_off", old.code).catch(() => null)))
        return stop(failed);
    }
    const done = await pairingAction("print_on", value).catch(() => null);
    if (!done) {
      setDevices(rows);
      return stop(failed);
    }
    setDevices(done);
    setCode("");
    stop(
      "Caisse activée. Sur la caisse, touchez « Démarrer l’impression automatique ».",
    );
  }
  /** Old orders must not all come out in the kitchen at once. */
  async function settleQueue() {
    const queue = await queueAction("waiting", null).catch(() => null);
    if (!queue) {
      setMessage(t("File d’attente illisible. Réessayez."));
      return false;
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
      setMessage(t("Anciennes commandes non écartées. Réessayez."));
      return false;
    }
    return true;
  }
  async function startPrinting(value: string) {
    if (busy) return;
    setBusy(true);
    const ready = await settleQueue();
    setBusy(false);
    if (ready && confirm(t("Activer la caisse et l’impression en cuisine ?")))
      await run("print_on", value);
  }
  return (
    <section className="sb-card sb-stack">
      <h3>{t("Caisse Android")}</h3>
      <Installer />
      <h4>{t("Jumeler la caisse")}</h4>
      <p>
        {t(
          "Saisissez le code affiché sur votre caisse, et aucun autre. Gardez les deux écrans ouverts quelques secondes.",
        )}
      </p>
      <form
        className="sb-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^[0-9A-F]{16}$/.test(normalized)) void activate(normalized);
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
          {t("Accepter et activer la caisse")}
        </button>
      </form>
      <button
        className="sb-outline"
        disabled={busy}
        onClick={() => run("list")}
      >
        {devices.length ? t("Actualiser") : t("Afficher ma caisse")}
      </button>
      <div role="status">{message || (busy && t("Vérification…"))}</div>
      {devices.map((d) => (
        <div className="sb-stack" key={d.code}>
          <strong>
            {d.code.match(/.{4}/g)?.join(" ")} ·{" "}
            {!d.connected
              ? t("En attente de connexion")
              : d.prints
                ? t("Caisse activée")
                : t("Connectée")}
          </strong>
          {d.connected && (
            <button
              className={d.prints ? "sb-outline" : "sb-primary"}
              disabled={busy}
              onClick={() =>
                d.prints
                  ? confirm(t("Bloquer la caisse et arrêter l’impression ?")) &&
                    void run("print_off", d.code)
                  : void startPrinting(d.code)
              }
            >
              {d.prints ? t("Désactiver la caisse") : t("Activer la caisse")}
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
