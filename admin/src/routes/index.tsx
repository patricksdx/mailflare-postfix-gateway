import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Check,
  CircleHelp,
  Copy,
  Globe2,
  LoaderCircle,
  Mail,
  Plus,
  RefreshCw,
  Router,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import type { MailRoute } from "../server/routes";

export const Route = createFileRoute("/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const [routes, setRoutes] = useState<MailRoute[]>([]);
  const [domain, setDomain] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("25");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/routes");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "No se pudieron cargar las rutas.");
      setRoutes(body.routes);
      setLastUpdated(new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error inesperado.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async (nextRoutes: MailRoute[]) => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/routes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routes: nextRoutes }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "No se guardaron los cambios.");
      setRoutes(body.routes);
      setLastUpdated(new Date());
      setNotice("Cambios guardados. Postfix actualizará las rutas en unos segundos.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error inesperado.");
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  const sortedRoutes = useMemo(
    () => [...routes].sort((a, b) => a.domain.localeCompare(b.domain)),
    [routes],
  );

  async function addRoute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const added = await save([...routes, { domain, host, port: Number(port) }]);
    if (added) {
      setDomain("");
      setHost("");
      setPort("25");
    }
  }

  async function deleteRoute(route: MailRoute) {
    if (routes.length <= 1) {
      setError("Debe quedar al menos una ruta configurada.");
      return;
    }
    await save(routes.filter((item) => item.domain !== route.domain));
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-slate-950 text-white shadow-sm">
              <Mail className="size-5" strokeWidth={1.8} />
            </div>
            <div>
              <div className="font-semibold tracking-tight">Mailflare Gateway</div>
              <div className="text-xs text-slate-500">Panel de administración</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="success"><span className="mr-1.5 size-1.5 rounded-full bg-emerald-500" />Panel disponible</Badge>
            <div className="ml-3 hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-slate-700">Administrador</div>
              <div className="text-[11px] text-slate-500">Acceso protegido</div>
            </div>
            <div className="ml-1 flex size-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
              AD
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
              <Router className="size-3.5" /> Infraestructura / SMTP
            </div>
            <h1 className="text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-[34px]">
              Rutas de correo
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Administra cómo se enruta el correo entrante desde Postfix hacia tus instancias de Mailflare.
            </p>
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={loading || saving}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>

        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard icon={<Globe2 />} label="Dominios enrutados" value={loading ? "—" : routes.length.toString()} detail="Dominios activos" />
          <StatCard icon={<Activity />} label="Administración" value="Conectada" detail="API de rutas disponible" tone="green" />
          <StatCard icon={<ShieldCheck />} label="Protección" value="Activa" detail="Panel protegido con autenticación" tone="blue" />
        </section>

        {(error || notice) && (
          <div className={`mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role={error ? "alert" : "status"}>
            {error ? <CircleHelp className="mt-0.5 size-4 shrink-0" /> : <Check className="mt-0.5 size-4 shrink-0" />}
            <span className="flex-1">{error || notice}</span>
            <button className="opacity-60 hover:opacity-100" onClick={() => { setError(""); setNotice(""); }} aria-label="Cerrar aviso"><X className="size-4" /></button>
          </div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Dominios configurados</h2>
                <p className="mt-1 text-sm text-slate-500">Los mensajes para estos dominios se entregan al destino SMTP indicado.</p>
              </div>
              <Badge variant="outline">{routes.length} {routes.length === 1 ? "ruta" : "rutas"}</Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dominio destinatario</TableHead>
                      <TableHead>Destino SMTP</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-[64px] text-right"><span className="sr-only">Acciones</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={4} className="h-36 text-center text-slate-500"><LoaderCircle className="mx-auto mb-2 size-5 animate-spin" />Cargando rutas…</TableCell></TableRow>
                    ) : sortedRoutes.length === 0 ? (
                      <TableRow><TableCell colSpan={4} className="h-36 text-center text-slate-500">No hay rutas configuradas.</TableCell></TableRow>
                    ) : sortedRoutes.map((route) => (
                      <TableRow key={route.domain}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500"><Globe2 className="size-4" /></div>
                            <div><div className="font-medium text-slate-900">{route.domain}</div><div className="mt-0.5 text-xs text-slate-500">Dominio de correo</div></div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-2.5 py-1.5 font-mono text-xs text-slate-700">
                            <span className="size-1.5 rounded-full bg-emerald-500" />{route.host}:{route.port}
                          </div>
                        </TableCell>
                        <TableCell><Badge variant="success">Activa</Badge></TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" aria-label={`Eliminar ruta ${route.domain}`} title="Eliminar ruta" disabled={saving || routes.length <= 1} onClick={() => void deleteRoute(route)}>
                            <Trash2 className="size-4 text-slate-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-col gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-500" />Cambios aplicados automáticamente por Postfix</span>
                <span>{lastUpdated ? `Actualizado ${lastUpdated.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}` : "Sin sincronizar"}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-start gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Plus className="size-4" /></div>
                <div><h2 className="text-base font-semibold tracking-tight">Agregar ruta</h2><p className="mt-1 text-sm text-slate-500">Conecta otro dominio a Mailflare.</p></div>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={(event) => void addRoute(event)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="domain">Dominio de correo</Label>
                  <Input id="domain" autoComplete="off" placeholder="ejemplo.com" value={domain} onChange={(event) => setDomain(event.target.value)} required />
                  <p className="text-xs text-slate-500">El dominio que aparece después de @ en la dirección.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="host">Servicio Mailflare</Label>
                  <Input id="host" autoComplete="off" placeholder="mailflare" value={host} onChange={(event) => setHost(event.target.value)} required />
                  <p className="text-xs text-slate-500">Nombre o alias en la red privada <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">mailflare-smtp</code>.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="port">Puerto SMTP</Label>
                  <Input id="port" type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} required />
                </div>
                <Button type="submit" className="w-full" disabled={saving || loading}>
                  {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  {saving ? "Guardando ruta…" : "Agregar ruta"}
                  {!saving && <ArrowRight className="ml-auto size-4 opacity-70" />}
                </Button>
              </form>
              <div className="mt-5 rounded-lg border border-blue-100 bg-blue-50/70 p-3.5">
                <div className="flex gap-2.5">
                  <ArrowDownToLine className="mt-0.5 size-4 shrink-0 text-blue-700" />
                  <p className="text-xs leading-5 text-blue-900/80"><span className="font-medium text-blue-950">Antes de agregar:</span> conecta la instancia destino a la red Docker <code className="font-mono">mailflare-smtp</code> y confirma que escucha en el puerto seleccionado.</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <footer className="mt-8 flex flex-col gap-2 border-t border-slate-200 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>Mailflare SMTP Gateway <span className="mx-1.5 text-slate-300">·</span> Enrutamiento de correo entrante</span>
          <button className="inline-flex items-center gap-1.5 text-slate-500 transition hover:text-slate-900" onClick={() => navigator.clipboard?.writeText("mailflare-smtp")}><Copy className="size-3.5" />Nombre de red <code className="font-mono">mailflare-smtp</code></button>
        </footer>
      </main>
    </div>
  );
}

function StatCard({ icon, label, value, detail, tone = "slate" }: { icon: ReactNode; label: string; value: string; detail: string; tone?: "slate" | "green" | "blue" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-blue-50 text-blue-700",
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div><div className="text-sm text-slate-500">{label}</div><div className="mt-2 text-[26px] font-semibold tracking-tight text-slate-950">{value}</div><div className="mt-1 text-xs text-slate-500">{detail}</div></div>
        <div className={`flex size-10 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</div>
      </div>
    </Card>
  );
}
