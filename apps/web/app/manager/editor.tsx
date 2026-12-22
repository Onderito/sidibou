"use client";
import {
  useActionState,
  useState,
  startTransition,
  useEffect,
  useRef,
} from "react";
import { Plus, Trash2 } from "lucide-react";
import { preparePhoto } from "./photo";
import { saveDay, uploadReceipt } from "./actions";
import { useLang } from "./lang";
import {
  categories,
  keys,
  type Day,
  type Expense,
  type Category,
} from "./model";

type Line = Expense & { photo?: File };
function PhotoLink({ photo, receipt }: { photo?: File; receipt?: string }) {
  const { t } = useLang();
  const anchor = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!photo || !anchor.current) return;
    const local = URL.createObjectURL(photo);
    anchor.current.href = local;
    return () => URL.revokeObjectURL(local);
  }, [photo]);
  const href = receipt
    ? "/manager/receipt?file=" + encodeURIComponent(receipt)
    : undefined;
  return href || photo ? (
    <a ref={anchor} target="_blank" rel="noopener noreferrer" href={href}>
      {t("Voir la photo ↗")}
    </a>
  ) : null;
}
export default function Editor({
  day,
  data,
  legacy,
  demo,
}: {
  day: string;
  data?: Day;
  legacy: boolean;
  demo: boolean;
}) {
  const { t, money } = useLang();
  const [message, action, pending] = useActionState(saveDay, "");
  const [lines, setLines] = useState<Line[]>(data?.expenses || []);
  const [photo, setPhoto] = useState<File>();
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const sent = useRef(new WeakMap<File, string>());
  const [sales, setSales] = useState(data?.manual ?? data?.sales ?? 0);
  const [base, setBase] = useState(() =>
    Object.fromEntries(
      keys.map((k) => [
        k,
        (data?.[k] || 0) -
          lines.reduce((s, x) => s + (x.category === k ? x.amount : 0), 0),
      ]),
    ),
  );
  const [adding, setAdding] = useState(false);
  const [category, setCategory] = useState<Category>("supplies");
  const [supplier, setSupplier] = useState("");
  const [invoice, setInvoice] = useState("");
  const [amount, setAmount] = useState(0);
  const total = (k: Category) =>
    base[k] +
    lines.reduce((sum, x) => sum + (x.category === k ? x.amount : 0), 0);
  const cost = keys.reduce((s, k) => s + total(k), 0);
  const baht = {
    type: "number",
    min: 0,
    max: 9999999.99,
    step: 0.01,
    inputMode: "decimal" as const,
  };
  const satang = (v: string) => Math.round(Number(v) * 100);
  return (
    <form
      className="sb-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (demo || adding || pending || uploading || processing) return;
        const form = new FormData(e.currentTarget);
        setProblem("");
        setUploading(true);
        try {
          const expenses: Expense[] = [];
          for (const { photo, ...line } of lines) {
            if (photo) {
              const data = new FormData();
              data.set("photo", photo);
              const name =
                sent.current.get(photo) ?? (await uploadReceipt(data));
              if (!name) throw Error();
              sent.current.set(photo, name);
              line.receipt = name;
            }
            expenses.push(line);
          }
          form.set("expenses", JSON.stringify(expenses));
          startTransition(() => action(form));
        } catch {
          setProblem(
            t(
              "Envoi de la photo impossible. La journée n’a pas été enregistrée. Vérifie ta connexion et réessaie.",
            ),
          );
        } finally {
          setUploading(false);
        }
      }}
    >
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="revision" value={data?.revision ?? 0} />
      <fieldset disabled={pending || uploading} className="sb-stack">
        <input type="hidden" name="legacy" value={legacy ? "yes" : "no"} />
        <div className="sb-card sb-stack">
          <h3>{t("Encaissements du jour")}</h3>
          {!!data?.paid && (
            <p>
              {t("Déjà encaissé dans Sidi Bou :")} <b>{money(data.paid)}</b>
            </p>
          )}
          <p>
            {t(
              "Les paiements pris dans Sidi Bou s’ajoutent tout seuls. Saisis ici seulement le reste, par exemple GPOS. Sinon, mets 0.",
            )}
          </p>
          <div className="sb-fields">
            <label>
              {t("Autres recettes, hors Sidi Bou (฿)")}
              <input
                {...baht}
                name="sales"
                required
                placeholder="0"
                defaultValue={data ? (data.manual ?? data.sales) / 100 : ""}
                onChange={(e) => setSales(satang(e.target.value))}
              />
            </label>
            <label>
              {t("Clients (facultatif)")}
              <input
                type="number"
                min="0"
                max="9999"
                name="guests"
                defaultValue={data?.guests ?? ""}
              />
            </label>
          </div>
        </div>
        <div className="sb-card sb-stack">
          <h3>{t("Dépenses")}</h3>
          <p>
            {t(
              "Ces montants s’ajoutent aux factures détaillées. Saisis chaque dépense une seule fois.",
            )}
          </p>
          <div className="sb-fields">
            {keys.map((k) => (
              <label key={k}>
                {t(categories[k])} (฿)
                <input
                  {...baht}
                  required
                  defaultValue={base[k] / 100}
                  onChange={(e) =>
                    setBase({ ...base, [k]: satang(e.target.value) })
                  }
                />
                <input
                  type="hidden"
                  name={k}
                  value={(total(k) / 100).toFixed(2)}
                />
              </label>
            ))}
          </div>
          {lines.map((l, i) => (
            <div className="sb-row" key={i}>
              <div>
                <b>{l.supplier}</b>
                <p>
                  {t(categories[l.category])} ·{" "}
                  {l.invoice || t("Sans référence")}
                </p>
              </div>
              <PhotoLink photo={l.photo} receipt={l.receipt} />
              <b>{money(l.amount)}</b>
              <button
                type="button"
                aria-label={t("Retirer") + " " + l.supplier}
                onClick={() => setLines(lines.filter((_, j) => i !== j))}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
          {!legacy && !adding && (
            <button
              className="sb-outline"
              type="button"
              onClick={() => setAdding(true)}
            >
              <Plus />
              {t("Détailler une facture")}
            </button>
          )}
          {adding && (
            <div className="sb-stack">
              <div className="sb-fields">
                <label>
                  {t("Catégorie")}
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Category)}
                  >
                    {keys.map((k) => (
                      <option key={k} value={k}>
                        {t(categories[k])}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Fournisseur ou libellé")}
                  <input
                    required
                    maxLength={90}
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                  />
                </label>
                <label>
                  {t("N° de facture (facultatif)")}
                  <input
                    maxLength={80}
                    value={invoice}
                    onChange={(e) => setInvoice(e.target.value)}
                  />
                </label>
                <label>
                  {t("Montant (฿)")}
                  <input
                    {...baht}
                    min={0.01}
                    required
                    onChange={(e) =>
                      setAmount(
                        e.target.validity.valid ? satang(e.target.value) : 0,
                      )
                    }
                  />
                </label>
              </div>
              <label>
                {t("Photo de la facture (facultatif)")}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  disabled={processing}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setProcessing(true);
                    setProblem("");
                    setPhoto(undefined);
                    try {
                      setPhoto(await preparePhoto(file));
                    } catch {
                      if (inputRef.current) inputRef.current.value = "";
                      setProblem(
                        t(
                          "Image illisible ou trop grande. Choisis un JPEG ou PNG de moins de 20 Mo.",
                        ),
                      );
                    } finally {
                      setProcessing(false);
                    }
                  }}
                />
              </label>
              {processing && (
                <p role="status">{t("Préparation de la photo…")}</p>
              )}
              {photo && (
                <div className="sb-row">
                  <PhotoLink key={photo.size} photo={photo} />
                  <span>{Math.ceil(photo.size / 1024)} Ko</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(undefined);
                      if (inputRef.current) inputRef.current.value = "";
                    }}
                  >
                    {t("Retirer la photo")}
                  </button>
                </div>
              )}
              <p>
                {demo
                  ? t("Démo · La photo reste sur cet appareil.")
                  : t(
                      "La photo sera envoyée dans le stockage privé lors de l’enregistrement.",
                    )}
              </p>
              <div className="sb-row">
                <button
                  disabled={processing}
                  type="button"
                  onClick={() => {
                    setAdding(false);
                    setPhoto(undefined);
                    setProblem("");
                    setAmount(0);
                  }}
                >
                  {t("Annuler")}
                </button>
                <button
                  className="sb-primary"
                  type="button"
                  disabled={
                    processing ||
                    !supplier.trim() ||
                    amount <= 0 ||
                    lines.length >= 100
                  }
                  onClick={() => {
                    setLines([
                      ...lines,
                      { category, supplier, invoice, amount, photo },
                    ]);
                    setAdding(false);
                    setPhoto(undefined);
                    setProblem("");
                    setSupplier("");
                    setInvoice("");
                    setAmount(0);
                  }}
                >
                  {t("Ajouter à la journée")}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="sb-card sb-stack">
          <div className="sb-row">
            <span>
              {t("Dépenses ·")} {money(cost)}
            </span>
            <b>
              {t("Solde ·")} {money(sales + (data?.paid ?? 0) - cost)}
            </b>
          </div>
          {problem && <p role="alert">{problem}</p>}
          {message && <p role="alert">{t(message)}</p>}
          <button className="sb-primary" disabled={pending || adding || demo}>
            {demo
              ? t("Démo · saisie non enregistrée")
              : uploading
                ? t("Envoi des factures…")
                : pending
                  ? t("Enregistrement…")
                  : data?.revision
                    ? t("Corriger la journée")
                    : t("Enregistrer la journée")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
