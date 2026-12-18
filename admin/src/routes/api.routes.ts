import { createFileRoute } from "@tanstack/react-router";
import { loadRoutes, saveRoutes } from "../server/routes";

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function validSameOrigin(request: Request) {
  try {
    const origin = new URL(request.headers.get("origin") || "");
    const host = request.headers.get("host");
    const localHttp =
      origin.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(origin.hostname);
    return (origin.protocol === "https:" || localHttp) &&
      origin.host.toLowerCase() === String(host).toLowerCase();
  } catch {
    return false;
  }
}

async function readJson(request: Request) {
  const maxBodyBytes = 64 * 1024;
  const declaredSize = Number(request.headers.get("content-length") || 0);
  if (declaredSize > maxBodyBytes) throw new Error("El contenido excede el límite permitido.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBodyBytes) {
    throw new Error("El contenido excede el límite permitido.");
  }
  return JSON.parse(text);
}

export const Route = createFileRoute("/api/routes")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return json({ routes: await loadRoutes() });
        } catch {
          return json({ error: "No se pudo leer la configuración de rutas." }, 500);
        }
      },
      PUT: async ({ request }) => {
        if (!validSameOrigin(request)) {
          return json({ error: "Origen HTTPS no válido." }, 403);
        }
        try {
          const body = await readJson(request);
          const routes = await saveRoutes(body.routes);
          return json({ ok: true, routes });
        } catch (error) {
          return json(
            { error: error instanceof Error ? error.message : "Solicitud no válida." },
            400,
          );
        }
      },
    },
  },
});
