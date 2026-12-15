import { createHmac, timingSafeEqual } from "node:crypto";
import release from "./release.json";

function signature(value: string) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key?.startsWith("sb_secret_")) throw Error("Configuration indisponible");
  return createHmac("sha256", key)
    .update("install/v1/" + release.sha256 + "/" + value)
    .digest();
}

function digits(minute: number) {
  return (signature("code/" + minute).readUIntBE(0, 6) % 1e12)
    .toString()
    .padStart(12, "0");
}

export function invite(now = Date.now()) {
  const minute = Math.floor(now / 60000);
  return { code: digits(minute), expires: (minute + 10) * 60000 };
}

export function permit(input: string, now = Date.now()) {
  const code = input.replace(/[ -]/g, "");
  if (!/^\d{12}$/.test(code)) return null;
  const minute = Math.floor(now / 60000);
  let valid = false;
  for (let i = 0; i < 10; i++)
    valid =
      timingSafeEqual(Buffer.from(code), Buffer.from(digits(minute - i))) ||
      valid;
  if (!valid) return null;
  const until = now + 120000;
  return until + "." + signature("ticket/" + until).toString("hex");
}

export function authorized(ticket: string, now = Date.now()) {
  if (!/^\d{13}\.[a-f0-9]{64}$/.test(ticket)) return false;
  const [until, mac] = ticket.split(".");
  return (
    Number(until) > now &&
    timingSafeEqual(Buffer.from(mac, "hex"), signature("ticket/" + until))
  );
}
