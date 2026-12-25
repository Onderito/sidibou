"use server";

import { receiptRequest } from "./storage";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { access as session, refresh, readTokens, tokenCookies } from "./session";

const path = "/manager";

async function request(endpoint: string, data: object, token?: string) {
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!apikey?.startsWith("sb_publishable_") || !process.env.SUPABASE_URL)
    return null;
  try {
    return await fetch(process.env.SUPABASE_URL + endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
    });
  } catch {
    return null;
  }
}

export async function login(form: FormData) {
  const response = await request("/auth/v1/token?grant_type=password", {
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!response?.ok) redirect(path + "?error=login");
  const tokens = readTokens(await response.json());
  if (!tokens) redirect(path + "?error=login");
  const jar = await cookies();
  for (const cookie of tokenCookies(tokens)) jar.set(cookie);
  redirect(path);
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(session)?.value;
  // End this device only, the other ones stay signed in.
  if (token) await request("/auth/v1/logout?scope=local", {}, token);
  for (const name of [session, refresh]) jar.set(name, "", { path, maxAge: 0 });
  redirect(path);
}

export async function readDashboard(day: string) {
  const jar = await cookies();
  const token = jar.get(session)?.value;
  // Still signed in, but the renewal did not go through: offer a retry, not a login.
  if (!token) return jar.get(refresh)?.value ? false : null;
  const result = await request(
    "/rest/v1/rpc/manager_dashboard",
    { p_day: day },
    token,
  );
  if (result?.ok) return result.json();
  if (result?.status === 401) return null;
  if (result?.status !== 404) return false;
  const response = await request(
    "/rest/v1/rpc/manager_day",
    { p_day: day },
    token,
  );
  if (!response?.ok) return false;
  const entry = await response.json();
  return {
    legacy: true,
    days: entry.revision ? [{ ...entry, expenses: [] }] : [],
    profile: { name: "Sidi Bou", target: 0 },
    items: {},
    orders: [],
  };
}

export async function saveDay(_: string, form: FormData) {
  const token = (await cookies()).get(session)?.value;
  if (!token)
    return "Session expirée. Reconnecte-toi avant de ressaisir la journée.";
  const day = String(form.get("day"));
  const values: Record<string, number | null> = {};
  for (const key of ["sales", "supplies", "wages", "bills", "other"]) {
    const value = String(form.get(key)).trim().replace(",", ".");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(value))
      return "Vérifie les montants en bahts.";
    values[key] = Math.round(Number(value) * 100);
  }
  const guests = String(form.get("guests"));
  const revision = String(form.get("revision"));
  if (!/^\d{0,4}$/.test(guests) || !/^\d+$/.test(revision))
    return "Vérifie la saisie.";
  values.guests = guests ? Number(guests) : null;
  values.revision = Number(revision);
  const legacy = form.get("legacy") === "yes";
  let expenses: unknown;
  try {
    expenses = JSON.parse(String(form.get("expenses") || "[]"));
  } catch {
    return "Le détail des factures est illisible.";
  }
  if (!Array.isArray(expenses) || expenses.length > 100)
    return "Vérifie le nombre de factures.";
  const response = await request(
    "/rest/v1/rpc/" + (legacy ? "manager_day" : "manager_save"),
    { p_day: day, p_values: legacy ? values : { ...values, expenses } },
    token,
  );
  if (response?.status === 409)
    return "Cette journée a déjà changé. Recharge-la avant de corriger les montants.";
  if (!response?.ok)
    return "Enregistrement non confirmé. Vérifie ta connexion et recharge la journée.";
  revalidatePath(path);
  redirect(path + "?day=" + encodeURIComponent(day) + "&saved=1");
}

export async function updateSetting(_: string, form: FormData) {
  const token = (await cookies()).get(session)?.value;
  if (!token) return "Session expirée. Reconnecte-toi.";
  const item = form.has("id");
  const values = item
    ? {
        id: form.get("id"),
        price: form.get("price"),
        available: form.has("available"),
        oldPrice: form.get("oldPrice"),
        oldAvailable: form.get("oldAvailable"),
      }
    : {
        name: form.get("name"),
        target: Math.round(Number(form.get("target")) * 100),
      };
  const result = await request(
    "/rest/v1/rpc/manager_update",
    { p_type: item ? "item" : "profile", p_values: values },
    token,
  );
  if (!result?.ok)
    return result?.status === 409
      ? "Carte modifiée ailleurs. Recharge la page."
      : "Modification non confirmée.";
  revalidatePath(path);
  return "Enregistré";
}

export async function uploadReceipt(form: FormData) {
  const file = form.get("photo");
  if (
    !(file instanceof File) ||
    file.type !== "image/jpeg" ||
    file.size > 524288 ||
    !file.size
  )
    return null;
  const signature = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (signature[0] !== 255 || signature[1] !== 216 || signature[2] !== 255)
    return null;
  const name = crypto.randomUUID() + ".jpg";
  const result = await receiptRequest(name, file);
  return result?.ok ? name : null;
}

export async function tableAction(
  operation: string,
  label?: string,
  qr?: string,
) {
  const token = (await cookies()).get(session)?.value;
  if (
    !token ||
    !["list", "create", "enable", "disable", "renew"].includes(operation)
  )
    return { error: "Reconnecte-toi." };
  const response = await request(
    "/rest/v1/rpc/manager_tables",
    { p_action: operation, p_label: label ?? null, p_token: qr ?? null },
    token,
  );
  if (!response?.ok)
    return {
      error:
        response?.status === 409
          ? "Ce nom de table existe déjà."
          : "Action non confirmée. Recharge les tables avant de réessayer.",
    };
  const tables: { label: string; token: string; active: boolean }[] =
    await response.json();
  return { tables };
}

export async function pairingAction(action: "approve"|"revoke"|"list"|"print_on"|"print_off", code: string) {
  const token = (await cookies()).get(session)?.value;
  if (!token || !["approve","revoke","list","print_on","print_off"].includes(action) || typeof code !== "string" ||
    (action !== "list" && !/^[0-9A-F]{16}$/.test(code))) return null;
  const response = await request("/rest/v1/rpc/manager_pair",{p_action:action,p_code:code},token);
  if (!response?.ok) return null;
  return await response.json() as {code:string;connected:boolean;prints:boolean}[];
}

export async function queueAction(action: "waiting"|"dismiss"|"printed"|"reprint", order: number|null) {
  const token = (await cookies()).get(session)?.value;
  if (!token || !["waiting","dismiss","printed","reprint"].includes(action) ||
    (action !== "waiting" && !Number.isSafeInteger(order))) return null;
  const response = await request("/rest/v1/rpc/manager_queue",{p_action:action,p_order:order},token);
  if (!response?.ok) return null;
  return await response.json() as {count:number;last:number|null};
}

export type Sale = { item: string; quantity: number; total: number };
export async function monthSales(day: string): Promise<Sale[] | null> {
  const token = (await cookies()).get(session)?.value;
  if (!token || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const response = await request(
    "/rest/v1/rpc/manager_sales",
    { p_day: day },
    token,
  );
  return response?.ok ? response.json() : null;
}
