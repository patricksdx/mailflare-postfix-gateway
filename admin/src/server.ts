import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { checkBasicAuth } from "./server/auth";

const securityHeaders: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'",
};

function withHeaders(response: Response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default createServerEntry({
  async fetch(request, options) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return withHeaders(new Response("ok", { headers: { "Content-Type": "text/plain; charset=utf-8" } }));
    }
    const auth = checkBasicAuth(request);
    if (auth !== "authorized") {
      return withHeaders(
        new Response(auth === "rate-limited" ? "Demasiados intentos; inténtalo más tarde." : "Autenticación requerida", {
          status: auth === "rate-limited" ? 429 : 401,
          headers: auth === "rate-limited" ? {} : {
            "WWW-Authenticate": 'Basic realm="Mailflare SMTP Router", charset="UTF-8"',
          },
        }),
      );
    }
    return withHeaders(await handler.fetch(request, options));
  },
});
