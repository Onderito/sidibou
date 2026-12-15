// Pilote Wi-Fi uniquement. Ne relaie ni cookies, ni pages ou actions Manager.
import { createServer, request } from "node:http";
import { isIPv4 } from "node:net";

const host = process.argv[2];
if (!isIPv4(host) || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
  throw Error("Adresse IPv4 privée requise");
const port = Number(process.argv[3] || 3003);
createServer(async (req, res) => {
  function fail(code) {
    res.writeHead(code);
    res.end();
  }
  if (req.headers.host !== host + ":" + port) return fail(404);
  const path = req.url.split("?")[0];
  const order = path === "/api/order" && req.method === "POST";
  const staticFile =
    /^\/_next\/static\/[A-Za-z0-9_/-]+\.(js|css|woff2|png)$/.test(path);
  const read = req.method === "GET" || req.method === "HEAD";
  if (
    !order &&
    !(
      read &&
      (path === "/" ||
        path === "/favicon.ico" ||
        staticFile ||
        path === "/_next/image")
    )
  )
    return fail(404);
  let target = path;
  if (path === "/_next/image") {
    const src = new URL(req.url, "http://localhost").searchParams.get("url");
    if (!/^\/_next\/static\/media\/sidi-bou\.[a-f0-9]+\.png$/.test(src || ""))
      return fail(404);
    target = src;
  }
  let body = "";
  if (order) {
    if (
      !req.headers["content-type"]?.startsWith("application/json") ||
      req.headers.origin !== "http://" + host + ":" + port
    )
      return fail(403);
    req.setEncoding("utf8");
    try {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32000) return fail(413);
      }
    } catch {
      return fail(400);
    }
  }
  const upstream = request(
    {
      hostname: "127.0.0.1",
      port: 3010,
      path: target,
      method: req.method,
      headers: order ? { "Content-Type": "application/json" } : {},
      timeout: 25000,
    },
    (r) => {
      res.writeHead(r.statusCode, {
        "Content-Type": r.headers["content-type"] ?? "application/octet-stream",
        "Cache-Control": staticFile ? "public, max-age=3600" : "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      });
      r.pipe(res);
    },
  );
  upstream.on("timeout", () => upstream.destroy());
  upstream.on("error", () => {
    if (!res.headersSent) fail(502);
    else res.destroy();
  });
  upstream.end(body);
}).listen(port, host, () => console.log("Aperçu du menu prêt"));
