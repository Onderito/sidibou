// From apps/web run node --env-file=.env.local scripts/upload-pilot.mjs
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const { bucket, file, sha256, bytes } = JSON.parse(
  readFileSync("app/install/release.json"),
);
const apk = readFileSync("../../.pilot/" + file);
const hash = (data) => createHash("sha256").update(data).digest("hex");
assert(apk.length === bytes && hash(apk) === sha256);
const {
  SUPABASE_URL: url,
  SUPABASE_SECRET_KEY: secret,
  SUPABASE_PUBLISHABLE_KEY: pub,
} = process.env;
assert(
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    secret?.startsWith("sb_secret_") &&
    pub?.startsWith("sb_publishable_"),
);
assert(!apk.includes(secret));
const api = (path, key = secret, body, type = "application/json") =>
  fetch(url + "/storage/v1/" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    headers: { apikey: key, ...(body ? { "Content-Type": type } : {}) },
    body,
    signal: AbortSignal.timeout(25000),
  });
async function check(r) {
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw Error("Storage " + r.status + " " + err.error + " " + err.statusCode);
  }
  return r;
}
const mime = "application/vnd.android.package-archive";
const buckets = await (await check(await api("bucket"))).json();
if (!buckets.some((b) => b.id === bucket)) {
  await check(
    await api(
      "bucket",
      secret,
      JSON.stringify({
        name: bucket,
        id: bucket,
        public: false,
        file_size_limit: 4000000,
        allowed_mime_types: [mime],
      }),
    ),
  );
}
const info = await (await check(await api("bucket/" + bucket))).json();
assert(info.public === false);
const object = bucket + "/" + file;
const path = "object/authenticated/" + object;
const existing = await api(path);
if (!existing.ok) {
  const err = await existing.json().catch(() => ({}));
  assert(
    existing.status === 404 ||
      Number(err.statusCode) === 404 ||
      err.error === "not_found",
    "Cannot verify missing object",
  );
  await check(await api("object/" + object, secret, apk, mime));
}
const saved = await (await check(await api(path))).arrayBuffer();
assert(hash(Buffer.from(saved)) === sha256);
for (const [p, key] of [
  [path, pub],
  ["object/public/" + object, null],
]) {
  const r = key
    ? await api(p, key)
    : await fetch(url + "/storage/v1/" + p, { redirect: "error" });
  assert([400, 401, 403, 404].includes(r.status));
  console.log(key ? "anonymous" : "public", r.status);
}
console.log("Private APK verified", bytes);
