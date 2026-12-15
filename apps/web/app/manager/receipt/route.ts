import { receiptRequest } from "../storage";
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("file") || "";
  const result = await receiptRequest(name);
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (
    !result?.ok ||
    result.headers.get("content-type")?.split(";")[0] !== "image/jpeg"
  )
    return new Response("Justificatif inaccessible. Vérifie ta session.", {
      status: 404,
      headers,
    });
  return new Response(result.body, {
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "Content-Disposition": 'inline; filename="facture.jpg"',
    },
  });
}
