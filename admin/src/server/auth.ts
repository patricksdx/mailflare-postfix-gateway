import { timingSafeEqual } from "node:crypto";

const adminUser = process.env.ADMIN_USER;
const adminPassword = process.env.ADMIN_PASSWORD;
const failedLogins = new Map<string, number[]>();

if (!adminUser || !adminPassword || adminUser.includes(":")) {
  throw new Error("Set ADMIN_USER (without ':') and ADMIN_PASSWORD");
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkBasicAuth(request: Request): "authorized" | "unauthorized" | "rate-limited" {
  const auth = request.headers.get("authorization") || "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (failedLogins.get(ip) || []).filter((time) => now - time < 15 * 60_000);
  if (recent.length >= 10) return "rate-limited";

  if (auth.startsWith("Basic ")) {
    let credentials = "";
    try {
      credentials = Buffer.from(auth.slice(6), "base64").toString("utf8");
    } catch {}
    const separator = credentials.indexOf(":");
    const username = separator < 0 ? "" : credentials.slice(0, separator);
    const password = separator < 0 ? "" : credentials.slice(separator + 1);
    if (safeEqual(username, adminUser!) && safeEqual(password, adminPassword!)) {
      failedLogins.delete(ip);
      return "authorized";
    }
  }
  recent.push(now);
  failedLogins.set(ip, recent);
  return "unauthorized";
}
