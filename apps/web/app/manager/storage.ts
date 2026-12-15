import { cookies } from "next/headers";

export const receiptName =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/;

export async function receiptRequest(name: string, body?: File) {
  const token = (await cookies()).get("sb_manager")?.value;
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (
    !token ||
    !url ||
    !apikey?.startsWith("sb_publishable_") ||
    !receiptName.test(name)
  )
    return null;
  try {
    return await fetch(
      url +
        "/storage/v1/object/" +
        (body ? "" : "authenticated/") +
        "sidi-bou-receipts/" +
        name,
      {
        method: body ? "POST" : "GET",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
        headers: {
          apikey,
          Authorization: "Bearer " + token,
          ...(body
            ? { "Content-Type": "image/jpeg", "Cache-Control": "0" }
            : {}),
        },
        body,
      },
    );
  } catch {
    return null;
  }
}
