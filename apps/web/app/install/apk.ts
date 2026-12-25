import { createHash } from "node:crypto";
import release from "./release.json";

// Private object, served only if it is exactly the published file.
let saved: ArrayBuffer | null = null;
export async function apk() {
  if (saved) return saved;
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !apikey)
    return null;
  try {
    const result = await fetch(
      url +
        "/storage/v1/object/authenticated/" +
        release.bucket +
        "/" +
        release.file,
      {
        headers: { apikey },
        signal: AbortSignal.timeout(25000),
        cache: "no-store",
        redirect: "error",
      },
    );
    if (!result.ok) return null;
    const data = await result.arrayBuffer();
    if (
      data.byteLength !== release.bytes ||
      createHash("sha256").update(Buffer.from(data)).digest("hex") !==
        release.sha256
    )
      return null;
    saved = data;
    return data;
  } catch {
    return null;
  }
}
