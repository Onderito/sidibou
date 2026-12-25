import { connection } from "next/server";
import { apk } from "../apk";
import release from "../release.json";

// Open to anyone with the link: the app is useless until the manager accepts the till.
export async function GET() {
  await connection();
  const data = await apk();
  if (!data)
    return new Response(null, {
      status: 303,
      headers: { "Cache-Control": "no-store", Location: "/install?error=file" },
    });
  return new Response(data, {
    headers: {
      // Kept by the CDN until the next deployment, to spare the storage quota.
      "Cache-Control": "public, max-age=0, s-maxage=604800",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="' + release.file + '"',
      "Content-Length": String(data.byteLength),
    },
  });
}
