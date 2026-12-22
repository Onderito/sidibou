"use client";
import { useEffect, useRef, useState } from "react";
import { QrCode, Download, Printer, RotateCw } from "lucide-react";
import { tableAction } from "./actions";
import { useLang } from "./lang";
import { useInApp } from "../caisse/in-app";

type Table = { label: string; token: string; active: boolean };
function Code({ table, demo }: { table: Table; demo: boolean }) {
  const { t } = useLang();
  const inApp = useInApp();
  const ref = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const [local, setLocal] = useState(true);
  useEffect(() => {
    let active = true;
    async function draw() {
      const qr = await import("qrcode");
      const canvas = ref.current;
      if (!canvas || !active) return;
      const origin = location.origin;
      const preview =
        location.protocol !== "https:" ||
        ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
      const link = demo ? origin + "/" : origin + "/#table=" + table.token;
      const code = document.createElement("canvas");
      await qr.toCanvas(code, link, {
        errorCorrectionLevel: "M",
        margin: 4,
        scale: 16,
        color: { dark: "#081e52", light: "#ffffff" },
      });
      if (!active) return;
      const c = canvas.getContext("2d");
      if (!c) throw Error();
      c.fillStyle = "#fffcf4";
      c.fillRect(0, 0, 1000, 1320);
      c.strokeStyle = "#d7a421";
      c.lineWidth = 7;
      c.strokeRect(22, 22, 956, 1276);
      c.textAlign = "center";
      c.fillStyle = "#081e52";
      c.font = "italic bold 96px Georgia";
      c.fillText("Sidi Bou", 500, 143);
      c.font = "bold 32px Arial";
      c.fillText("TUNISIAN KITCHEN & GRILL", 500, 205);
      const size = Math.min(800, code.width);
      c.drawImage(code, (1000 - size) / 2, 630 - size / 2, size, size);
      c.font = "bold 60px Arial";
      c.fillText("Table " + table.label, 500, 1100, 875);
      c.font = "bold 38px Arial";
      c.fillStyle = "#ab2036";
      c.fillText(
        demo
          ? "DÉMO · AUCUNE COMMANDE"
          : preview
            ? "TEST LOCAL · NE PAS DISTRIBUER"
            : "Scan to order · Commander",
        500,
        1180,
        890,
      );
      c.font = "36px Arial";
      c.fillStyle = "#081e52";
      c.fillText(
        demo || preview ? "Sidi Bou · Phuket" : "امسح الرمز للطلب",
        500,
        1245,
      );
      setLocal(preview);
      setUrl(link);
    }
    draw().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
    };
  }, [table.token, table.label, demo]);
  function download() {
    const a = document.createElement("a");
    a.download =
      "Sidi-Bou-" + table.label.replace(/[^a-z0-9_-]/gi, "_") + ".png";
    a.href = ref.current!.toDataURL("image/png");
    a.click();
  }
  return (
    <div className="sb-stack sb-print-code">
      {failed && (
        <p role="alert">
          {t("Impossible de générer le QR. Recharge la page.")}
        </p>
      )}
      <canvas
        ref={ref}
        width="1000"
        height="1320"
        aria-label={t("QR de la table") + " " + table.label}
      />
      {url && (
        <>
          {local && !demo && (
            <p>
              {t(
                "Sur ce Mac, le QR pointe vers le serveur local. Génère les exemplaires du restaurant depuis le site HTTPS après déploiement.",
              )}
            </p>
          )}
          {inApp && (
            <p>
              {t(
                "Pour enregistrer ou imprimer ce QR, ouvre Manager sur un téléphone ou un ordinateur.",
              )}
            </p>
          )}
          <div className="sb-row" hidden={inApp}>
            <button className="sb-outline" onClick={download}>
              <Download size={18} />
              PNG
            </button>
            <button className="sb-outline" onClick={() => window.print()}>
              <Printer size={18} />
              {t("Imprimer")}
            </button>
            <a target="_blank" rel="noreferrer" href={url}>
              {t("Ouvrir le menu")}
            </a>
          </div>
        </>
      )}
    </div>
  );
}
export default function Tables({ demo }: { demo: boolean }) {
  const { t } = useLang();
  const [rows, setRows] = useState<Table[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [open, show] = useState("");
  async function run(action: string, row?: Table) {
    if (busy) return;
    if (
      action === "renew" &&
      !confirm(
        t("Renouveler le QR de la table") +
          " " +
          row?.label +
          " " +
          t("? Tous les anciens exemplaires cesseront de fonctionner."),
      )
    )
      return;
    if (
      action === "disable" &&
      !confirm(
        t("Bloquer les nouvelles commandes de la table") +
          " " +
          row?.label +
          " ?",
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      if (demo) {
        setRows([{ label: "3", token: "demo", active: true }]);
        show("3");
        return;
      }
      const result = await tableAction(
        action,
        row?.label ?? name.trim(),
        row?.token,
      );
      if (!result.tables) {
        setMessage(t(result.error || "Action non confirmée."));
        show("");
        return;
      }
      setRows(result.tables);
      show(action === "create" ? name.trim() : row?.label || "");
      if (action === "create") setName("");
    } catch {
      setMessage(t("Connexion interrompue. Actualise les tables."));
      show("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sb-card sb-stack sb-tables">
      <h3>{t("Tables et QR codes")}</h3>
      <p>
        {t(
          "Chaque QR permet de commander à une table. Garde les liens privés jusqu’au service.",
        )}
      </p>
      <button
        className="sb-primary"
        disabled={busy}
        onClick={() => run("list")}
      >
        <QrCode size={20} />
        {busy
          ? t("Chargement…")
          : rows
            ? t("Actualiser les tables")
            : t("Gérer les tables")}
      </button>
      {message && <p role="alert">{message}</p>}
      {rows && !demo && (
        <form
          className="sb-stack"
          onSubmit={(e) => {
            e.preventDefault();
            run("create");
          }}
        >
          <label>
            {t("Nouvelle table")}
            <input
              maxLength={24}
              placeholder={t("Ex. Terrasse 2")}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button className="sb-outline" disabled={!name.trim() || busy}>
            {t("Créer la table")}
          </button>
        </form>
      )}
      {rows?.map((row) => (
        <div className="sb-stack" key={row.token}>
          <button
            className="sb-row"
            disabled={busy}
            onClick={() => show(open === row.label ? "" : row.label)}
            aria-expanded={open === row.label}
          >
            <b>
              {t("Table")} {row.label}
            </b>
            <span>
              {row.active ? t("Active") : t("Désactivée")}{" "}
              {open === row.label ? "−" : "+"}
            </span>
          </button>
          {open === row.label && (
            <>
              {row.active && <Code table={row} demo={demo} />}
              {!demo && (
                <div className="sb-row">
                  <button
                    disabled={busy}
                    onClick={() => run(row.active ? "disable" : "enable", row)}
                  >
                    {row.active ? t("Désactiver") : t("Réactiver")}
                  </button>
                  <button disabled={busy} onClick={() => run("renew", row)}>
                    <RotateCw size={16} />
                    {t("Renouveler le QR")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
