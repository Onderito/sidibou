import { cookies } from "next/headers";

export const tillCookie = "sb_till";
export const validToken = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{72}$/.test(value);

/** The terminal credential stays between the app, this server and the database. */
export async function cashier(token: string, action: string, data: object) {
  try {
    return await fetch(process.env.SUPABASE_URL + "/rest/v1/rpc/cashier", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY || "",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_terminal_token: token,
        p_action: action,
        p_data: data,
      }),
    });
  } catch {
    return null;
  }
}

export async function tillToken() {
  const value = (await cookies()).get(tillCookie)?.value;
  return validToken(value) ? value : null;
}
