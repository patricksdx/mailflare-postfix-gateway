import { createServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";

const port = Number(process.env.PORT || 8080);
const routesFile = process.env.ROUTES_FILE || "/data/routes.json";
const adminUser = process.env.ADMIN_USER;
const adminPassword = process.env.ADMIN_PASSWORD;
const maxBodyBytes = 64 * 1024;
const failedLogins = new Map();

if (!adminUser || !adminPassword || adminUser.includes(":")) {
  throw new Error("Set ADMIN_USER (without ':') and ADMIN_PASSWORD");
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function send(res, status, body, contentType = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  });
  res.end(body);
}

function authenticate(req, res) {
  const auth = req.headers.authorization || "";
  if (auth.startsWith("Basic ")) {
    let credentials = "";
    try {
      credentials = Buffer.from(auth.slice(6), "base64").toString("utf8");
    } catch {}
    const separator = credentials.indexOf(":");
    const username = separator < 0 ? "" : credentials.slice(0, separator);
    const password = separator < 0 ? "" : credentials.slice(separator + 1);
    const ip = req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (failedLogins.get(ip) || []).filter((time) => now - time < 15 * 60_000);
    if (recent.length >= 10) {
      send(res, 429, JSON.stringify({ error: "Demasiados intentos; inténtalo más tarde." }));
      return false;
    }
    if (safeEqual(username, adminUser) && safeEqual(password, adminPassword)) {
      failedLogins.delete(ip);
      return true;
    }
    recent.push(now);
    failedLogins.set(ip, recent);
  }

  res.writeHead(401, {
    "WWW-Authenticate": 'Basic realm="Mailflare SMTP Router", charset="UTF-8"',
    "Cache-Control": "no-store",
  });
  res.end("Autenticación requerida");
  return false;
}

function validDnsName(value, allowSingleLabel = false) {
  if (typeof value !== "string" || value.length > 253) return false;
  const labels = value.split(".");
  if (!allowSingleLabel && labels.length < 2) return false;
  return labels.every((label) =>
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label),
  );
}

function validateRoutes(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 1000) {
    throw new Error("Debe haber entre 1 y 1000 rutas.");
  }
  const seen = new Set();
  return value.map((route) => {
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

async function loadRoutes() {
  const contents = await readFile(routesFile, "utf8");
  return validateRoutes(JSON.parse(contents));
}

async function saveRoutes(routes) {
  const validated = validateRoutes(routes);
  const tempFile = `${routesFile}.${randomBytes(8).toString("hex")}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(validated, null, 2)}\n`, { mode: 0o600 });
  await rename(tempFile, routesFile);
  return validated;
}

async function readJson(req) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (Buffer.byteLength(data) > maxBodyBytes) throw new Error("El contenido excede el límite permitido.");
  }
  return JSON.parse(data);
}

function validSameOrigin(req) {
  try {
    const origin = new URL(req.headers.origin);
    const host = req.headers.host;
    return origin.protocol === "https:" && origin.host.toLowerCase() === String(host).toLowerCase();
  } catch {
    return false;
  }
}

const page = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Rutas de correo · Mailflare</title>
  <style>
    :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #0b1020; color: #edf2ff; }
    body { max-width: 900px; margin: 3rem auto; padding: 0 1rem; }
    h1 { margin-bottom: .4rem; } p { color: #aab6d3; }
    .card { background: #151d32; border: 1px solid #2c3855; border-radius: 14px; padding: 1.25rem; margin: 1.5rem 0; }
    table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: .8rem .5rem; border-bottom: 1px solid #2c3855; }
    input { box-sizing: border-box; width: 100%; padding: .7rem; margin: .25rem 0 1rem; border-radius: 8px; border: 1px solid #435171; background: #0b1020; color: white; }
    label { display: block; color: #c2cce2; font-size: .9rem; }
    button { border: 0; border-radius: 8px; padding: .65rem 1rem; cursor: pointer; background: #7195ff; color: #07112c; font-weight: 650; }
    button.delete { background: #462632; color: #ffd8df; }
    .row { display: grid; grid-template-columns: 2fr 2fr 1fr; gap: .75rem; }
    #status { min-height: 1.5rem; } .muted { font-size: .9rem; }
    @media(max-width:650px) { .row { grid-template-columns: 1fr; } table { font-size:.88rem; } }
  </style>
</head>
<body>
  <h1>Rutas de correo</h1>
  <p>Elige a qué instancia de Mailflare se entrega cada dominio. Postfix acepta únicamente los dominios de esta lista.</p>
  <section class="card">
    <h2>Dominios configurados</h2>
    <table><thead><tr><th>Dominio destinatario</th><th>Destino SMTP</th><th></th></tr></thead><tbody id="routes"></tbody></table>
    <p id="status" role="status"></p>
  </section>
  <section class="card">
    <h2>Agregar dominio</h2>
    <form id="add-form">
      <div class="row">
        <label>Dominio de correo<input id="domain" placeholder="ejemplo.com" required></label>
        <label>Servicio Mailflare en la red privada<input id="host" placeholder="mailflare-nuevo" required></label>
        <label>Puerto SMTP<input id="port" type="number" min="1" max="65535" value="25" required></label>
      </div>
      <button type="submit">Agregar dominio</button>
    </form>
    <p class="muted">El servicio destino debe estar conectado a la red Docker <code>mailflare-smtp</code>.</p>
  </section>
  <script>
    const tbody = document.querySelector("#routes");
    const status = document.querySelector("#status");
    let routes = [];
    function render() {
      tbody.replaceChildren();
      for (const [index, route] of routes.entries()) {
        const row = document.createElement("tr");
        const domain = document.createElement("td");
        const target = document.createElement("td");
        const action = document.createElement("td");
        const remove = document.createElement("button");
        domain.textContent = route.domain;
        target.textContent = route.host + ":" + route.port;
        remove.textContent = "Quitar";
        remove.className = "delete";
        remove.onclick = async () => { routes.splice(index, 1); await save(); };
        action.append(remove);
        row.append(domain, target, action);
        tbody.append(row);
      }
    }
    async function load() {
      const response = await fetch("/api/routes");
      if (!response.ok) throw new Error("No se pudieron cargar las rutas.");
      routes = (await response.json()).routes;
      render();
    }
    async function save() {
      status.textContent = "Guardando…";
      const response = await fetch("/api/routes", {
        method: "PUT", headers: {"Content-Type":"application/json"}, body: JSON.stringify({routes})
      });
      const body = await response.json();
      if (!response.ok) { status.textContent = body.error || "No se guardaron los cambios."; return; }
      routes = body.routes; render();
      status.textContent = "Guardado. Postfix aplicará los cambios en unos segundos.";
    }
    document.querySelector("#add-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      routes.push({
        domain: document.querySelector("#domain").value.trim(),
        host: document.querySelector("#host").value.trim(),
        port: Number(document.querySelector("#port").value)
      });
      await save();
      if (!status.textContent.startsWith("El dominio") && !status.textContent.includes("inválid")) event.target.reset();
    });
    load().catch((error) => { status.textContent = error.message; });
  </script>
</body>
</html>`;

createServer(async (req, res) => {
  const pathname = new URL(req.url || "/", "http://localhost").pathname;
  if (pathname === "/health") return send(res, 200, "ok", "text/plain; charset=utf-8");
  if (!authenticate(req, res)) return;
  if (req.method === "GET" && pathname === "/") return send(res, 200, page, "text/html; charset=utf-8");
  if (req.method === "GET" && pathname === "/api/routes") {
    try {
      return send(res, 200, JSON.stringify({ routes: await loadRoutes() }));
    } catch {
      return send(res, 500, JSON.stringify({ error: "No se pudo leer la configuración de rutas." }));
    }
  }
  if (req.method === "PUT" && pathname === "/api/routes") {
    if (!validSameOrigin(req)) return send(res, 403, JSON.stringify({ error: "Origen HTTPS no válido." }));
    try {
      const body = await readJson(req);
      const routes = await saveRoutes(body.routes);
      return send(res, 200, JSON.stringify({ ok: true, routes }));
    } catch (error) {
      return send(res, 400, JSON.stringify({ error: error.message || "Solicitud no válida." }));
    }
  }
  return send(res, 404, JSON.stringify({ error: "No encontrado." }));
}).listen(port, "0.0.0.0", () => {
  console.log(`Admin UI listening on port ${port}`);
});
