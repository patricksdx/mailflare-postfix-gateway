import { randomBytes } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";

export type MailRoute = { domain: string; host: string; port: number };

const routesFile = process.env.ROUTES_FILE || "/data/routes.json";

function validDnsName(value: unknown, allowSingleLabel = false): value is string {
  if (typeof value !== "string" || value.length > 253) return false;
  const labels = value.split(".");
  if (!allowSingleLabel && labels.length < 2) return false;
  return labels.every((label) =>
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label),
  );
}

export function validateRoutes(value: unknown): MailRoute[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 1000) {
    throw new Error("Debe haber entre 1 y 1000 rutas.");
  }
  const seen = new Set<string>();
  return value.map((route: Partial<MailRoute>) => {
    const domain = String(route?.domain || "").trim().toLowerCase();
    const host = String(route?.host || "").trim();
    const port = Number(route?.port ?? 25);
    if (!validDnsName(domain) || !validDnsName(host, true)) {
      throw new Error(`Dominio o destino inválido: ${domain || host}`);
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Puerto inválido para ${domain}.`);
    }
    if (seen.has(domain)) throw new Error(`El dominio ${domain} está repetido.`);
    seen.add(domain);
    return { domain, host, port };
  });
}

export async function loadRoutes() {
  return validateRoutes(JSON.parse(await readFile(routesFile, "utf8")));
}

export async function saveRoutes(value: unknown) {
  const routes = validateRoutes(value);
  const tempFile = `${routesFile}.${randomBytes(8).toString("hex")}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(routes, null, 2)}\n`, { mode: 0o600 });
  await rename(tempFile, routesFile);
  return routes;
}
