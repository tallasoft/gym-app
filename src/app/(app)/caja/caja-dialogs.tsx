"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Coins, EyeOff, LockOpen, ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";
import { abrirCaja, cerrarCaja, forzarCierreCaja, registrarEgreso, registrarIngresoExtra, retirarFondos, type CierreResultado } from "@/actions/caja";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/components/app/use-action";
import { TURNOS, UMBRAL_ACUMULADO_EGRESOS_SIN_PIN, UMBRAL_EGRESO_SIN_PIN } from "@/lib/constants";
import { formatDateTime, nowLocal } from "@/lib/dates";
import { cn, formatMoney, round2, soloDecimales, soloNumeros } from "@/lib/utils";
import { ESTADO_SESION_UI, type SesionActual } from "./types";

const toNum = (s: string) => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const money = (s: string) => soloDecimales(s);

function turnoSugerido(): string {
  const h = nowLocal().getUTCHours();
  return h < 12 ? "Mañana" : h < 18 ? "Tarde" : "Noche";
}

// ───────────────────────────── Apertura ─────────────────────────────

export function AbrirCajaCard({
  fondoSugerido,
  ultimoCierre,
  usuario,
}: {
  fondoSugerido: number;
  ultimoCierre: { username: string; cierreAt: Date | string | null; turno: string } | null;
  usuario: string;
}) {
  const [turno, setTurno] = React.useState<string>(turnoSugerido);
  const [monto, setMonto] = React.useState(fondoSugerido ? fondoSugerido.toFixed(2) : "0.00");
  const [obs, setObs] = React.useState("");
  const [pin, setPin] = React.useState("");
  const { pending, exec } = useAction();
  const n = toNum(monto);

  const fondoEsperado = round2(fondoSugerido ?? 0);
  const hayDiscrepancia = !!ultimoCierre && Number.isFinite(n) && round2(n) !== fondoEsperado;
  const dif = hayDiscrepancia ? round2(n - fondoEsperado) : 0;

  const valid =
    Number.isFinite(n) &&
    n >= 0 &&
    !!turno &&
    (!hayDiscrepancia || (obs.trim().length >= 3 && pin.length >= 4));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    exec(
      () =>
        abrirCaja({
          turno,
          montoInicial: round2(n),
          observaciones: obs.trim() || null,
          pin: hayDiscrepancia ? pin : null,
        }),
      { success: "Caja aperturada" }
    );
  }

  return (
    <Card className="mx-auto w-full max-w-xl">
      <form onSubmit={submit}>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <LockOpen className="size-5" />
            </div>
            <div>
              <CardTitle>Abrir caja</CardTitle>
              <CardDescription>
                No hay una sesión abierta. Se aperturará a nombre de <strong>{usuario}</strong>.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {ultimoCierre && (
            <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Último cierre: turno {ultimoCierre.turno} · {ultimoCierre.username} · {formatDateTime(ultimoCierre.cierreAt)} — fondo dejado{" "}
              <span className="tabular font-semibold text-foreground">{formatMoney(fondoSugerido)}</span>
            </div>
          )}

          {hayDiscrepancia && (
            <div className="flex gap-2.5 rounded-lg border border-warning/50 bg-warning/10 p-3.5 text-xs text-warning">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-warning" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  Discrepancia detectada con el fondo del turno anterior
                </p>
                <p className="text-muted-foreground">
                  El turno anterior ({ultimoCierre.turno} · {ultimoCierre.username}) dejó un fondo de{" "}
                  <strong className="text-foreground">{formatMoney(fondoEsperado)}</strong>, pero estás declarando{" "}
                  <strong className="text-foreground">{formatMoney(n)}</strong>.
                  {" "}Diferencia:{" "}
                  <span className={cn("tabular font-bold", dif < 0 ? "text-destructive" : "text-success")}>
                    {dif > 0 ? "+" : ""}{formatMoney(dif)}
                  </span>.
                </p>
                <p className="text-foreground font-medium pt-0.5">
                  Debes indicar obligatoriamente el motivo en observaciones y solicitar autorización con PIN de Administrador.
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Turno" required>
              <NativeSelect value={turno} onChange={(e) => setTurno(e.target.value)}>
                {TURNOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Monto inicial (S/)" required hint="Efectivo físico con el que inicia la caja.">
              <Input
                inputMode="decimal"
                filterMode="decimal"
                value={monto}
                onChange={(e) => setMonto(soloDecimales(e.target.value))}
                onFocus={(e) => e.target.select()}
                className={cn("tabular text-right", hayDiscrepancia && "border-warning text-warning font-bold")}
                autoFocus
              />
            </Field>
          </div>

          <Field
            label="Observaciones"
            required={hayDiscrepancia}
            hint={
              hayDiscrepancia
                ? "Obligatorio: Explica por qué el monto inicial no coincide con el fondo dejado por el turno anterior."
                : "Notas opcionales del inicio de turno."
            }
          >
            <Textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder={
                hayDiscrepancia
                  ? "Ej. Faltante en efectivo recibido del turno anterior / Billetes desgastados no recibidos..."
                  : "Opcional"
              }
            />
          </Field>

          {hayDiscrepancia && (
            <Field
              label="PIN de Administrador"
              required
              hint="Un administrador debe validar la apertura con discrepancia de fondo."
            >
              <Input
                type="password"
                inputMode="numeric"
                filterMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(soloNumeros(e.target.value))}
                className="font-mono tracking-[0.4em]"
                placeholder="••••"
              />
            </Field>
          )}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={!valid} loading={pending}>
            <LockOpen /> {hayDiscrepancia ? "Autorizar y abrir caja" : "Abrir caja"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// ───────────────────────────── Egreso / retiro ─────────────────────────────

export function MovimientoDialog({
  tipo,
  totalEgresosActual = 0,
  onOpenChange,
}: {
  tipo: "EGRESO" | "RETIRO_FONDOS" | "INGRESO_EXTRA" | null;
  totalEgresosActual?: number;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={!!tipo} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        {tipo && <MovimientoForm tipo={tipo} totalEgresosActual={totalEgresosActual} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  );
}

function MovimientoForm({
  tipo,
  totalEgresosActual = 0,
  onOpenChange,
}: {
  tipo: "EGRESO" | "RETIRO_FONDOS" | "INGRESO_EXTRA";
  totalEgresosActual?: number;
  onOpenChange: (o: boolean) => void;
}) {
  const [descripcion, setDescripcion] = React.useState("");
  const [monto, setMonto] = React.useState("");
  const [pin, setPin] = React.useState("");
  const { pending, exec } = useAction();
  const retiro = tipo === "RETIRO_FONDOS";
  const ingresoExtra = tipo === "INGRESO_EXTRA";

  const n = toNum(monto);
  const egresoSuperaTope =
    tipo === "EGRESO" &&
    Number.isFinite(n) &&
    n > 0 &&
    (n > UMBRAL_EGRESO_SIN_PIN || round2(totalEgresosActual + n) > UMBRAL_ACUMULADO_EGRESOS_SIN_PIN);

  const requierePin = retiro || ingresoExtra || egresoSuperaTope;
  const valid = descripcion.trim().length >= 3 && n > 0 && (!requierePin || pin.length >= 4);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const msg = ingresoExtra
      ? "Inyección de sencillo registrada"
      : retiro
      ? "Retiro registrado"
      : "Egreso registrado";
    const opts = { success: msg, onSuccess: () => onOpenChange(false) };
    if (ingresoExtra) exec(() => registrarIngresoExtra({ descripcion, monto: round2(n), pin }), opts);
    else if (retiro) exec(() => retirarFondos({ descripcion, monto: round2(n), pin }), opts);
    else exec(() => registrarEgreso({ descripcion, monto: round2(n), pin: pin || null }), opts);
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {ingresoExtra && <Coins className="size-4 text-success" />}
          {(retiro || egresoSuperaTope) && <ShieldAlert className="size-4 text-destructive" />}
          {ingresoExtra ? "Inyección de sencillo" : retiro ? "Retiro de fondos" : "Registrar egreso"}
        </DialogTitle>
        <DialogDescription>
          {ingresoExtra
            ? "Inyección de monedas o sencillo al cajón a mitad de turno. Requiere PIN de administrador."
            : retiro
            ? "Retiro de efectivo de la caja (p. ej. depósito o entrega al administrador). Requiere PIN de administrador."
            : "Salida de efectivo por gastos del turno (compras menores, servicios, etc.)."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <Field label="Descripción" required>
          <Input
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            maxLength={255}
            placeholder={
              ingresoExtra
                ? "Ej. Inyección de monedas de S/ 1 y S/ 2 para cambio"
                : retiro
                ? "Ej. Depósito bancario"
                : "Ej. Compra de útiles de limpieza"
            }
            autoFocus
          />
        </Field>
        <Field label="Monto (S/)" required>
          <Input
            inputMode="decimal"
            filterMode="decimal"
            value={monto}
            onChange={(e) => setMonto(soloDecimales(e.target.value))}
            placeholder="0.00"
            className="tabular text-right"
          />
        </Field>
        {egresoSuperaTope && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning space-y-1">
            <p className="font-semibold flex items-center gap-1.5 text-foreground">
              <ShieldAlert className="size-3.5 text-warning shrink-0" /> Autorización de Administrador requerida
            </p>
            <p className="text-muted-foreground">
              {n > UMBRAL_EGRESO_SIN_PIN
                ? `El monto supera el tope individual de S/ ${UMBRAL_EGRESO_SIN_PIN.toFixed(2)}.`
                : `El acumulado de egresos del turno superará el tope de S/ ${UMBRAL_ACUMULADO_EGRESOS_SIN_PIN.toFixed(2)} (acumulado actual: S/ ${totalEgresosActual.toFixed(2)}).`}
              {" "}Un administrador debe validar con su PIN para autorizar este egreso.
            </p>
          </div>
        )}
        {requierePin && (
          <Field
            label="PIN de administrador"
            required
            hint={
              egresoSuperaTope
                ? "Autorización obligatoria por superar el tope de egresos menores."
                : "Un administrador debe ingresar su PIN para autorizar."
            }
          >
            <Input
              type="password"
              inputMode="numeric"
              filterMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(soloNumeros(e.target.value))}
              className="font-mono tracking-[0.4em]"
            />
          </Field>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant={retiro || egresoSuperaTope ? "destructive" : "default"}
          className={cn(ingresoExtra && "bg-success text-success-foreground hover:bg-success/90")}
          disabled={!valid}
          loading={pending}
        >
          {ingresoExtra
            ? "Autorizar inyección"
            : retiro
            ? "Autorizar retiro"
            : egresoSuperaTope
            ? "Autorizar egreso"
            : "Registrar egreso"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ───────────────────────────── Cierre ─────────────────────────────

type CerrarProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sesion: SesionActual;
  onClosed: (r: CierreResultado) => void;
};

export function CerrarCajaDialog(props: CerrarProps) {
  return <CerrarCajaInner key={props.open ? "open" : "closed"} {...props} />;
}

function CerrarCajaInner({ open, onOpenChange, sesion, onClosed }: CerrarProps) {
  const [contado, setContado] = React.useState("");
  const [fondo, setFondo] = React.useState("");
  const [obs, setObs] = React.useState("");
  const [confirmar, setConfirmar] = React.useState(false);
  const { pending, exec } = useAction();

  const c = toNum(contado);
  const f = fondo === "" ? 0 : toNum(fondo);
  const errFondo = Number.isFinite(c) && Number.isFinite(f) && f > c ? "No puede superar el efectivo contado." : null;
  const valid = contado !== "" && Number.isFinite(c) && c >= 0 && Number.isFinite(f) && f >= 0 && !errFondo;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (!confirmar) {
      setConfirmar(true);
      return;
    }
    exec(() => cerrarCaja({ montoFinalReal: round2(c), fondoParaSiguiente: round2(f), observaciones: obs || null }), {
      success: "Caja cerrada",
      onSuccess: onClosed,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <EyeOff className="size-5 text-primary" />
              Cierre ciego de caja · Turno {sesion.turno}
            </DialogTitle>
            <DialogDescription>
              Arqueo a ciegas: El saldo esperado no se muestra en pantalla. Cuenta físicamente todo el dinero que tienes en el cajón e ingresa el monto.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
              <label className="text-sm font-semibold text-foreground block mb-1">
                ¿Cuánto efectivo tienes en la mano? <span className="text-destructive">*</span>
              </label>
              <p className="text-xs text-muted-foreground mb-3">
                Suma todos los billetes y monedas en el cajón (incluye el fondo inicial con el que abriste).
              </p>
              <div className="relative mx-auto max-w-xs">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-muted-foreground">S/</span>
                <Input
                  inputMode="decimal"
                  filterMode="decimal"
                  value={contado}
                  onChange={(e) => {
                    setContado(soloDecimales(e.target.value));
                    setConfirmar(false);
                  }}
                  placeholder="0.00"
                  className="tabular h-12 pl-10 pr-4 text-center text-2xl font-bold tracking-tight bg-background border-primary/40 focus-visible:ring-primary/30"
                  autoFocus
                />
              </div>
            </div>

            <Field label="Fondo que dejas para el siguiente turno (S/)" error={errFondo} hint="Efectivo que dejas en el cajón para el cambio del próximo compañero.">
              <Input
                inputMode="decimal"
                filterMode="decimal"
                value={fondo}
                onChange={(e) => {
                  setFondo(soloDecimales(e.target.value));
                  setConfirmar(false);
                }}
                placeholder="0.00"
                className="tabular text-right"
              />
            </Field>

            <Field label="Observaciones">
              <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} maxLength={500} placeholder="Notas del turno (opcional)..." />
            </Field>

            {confirmar && (
              <div className="flex gap-2.5 rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-foreground">¿Confirmas el monto contado?</p>
                  <p className="text-muted-foreground">
                    Declaras tener <strong className="tabular font-bold text-foreground">{formatMoney(c)}</strong> en efectivo y dejar{" "}
                    <strong className="tabular font-bold text-foreground">{formatMoney(f)}</strong> de fondo. El sistema calculará la diferencia contra las ventas y registrará el arqueo.
                  </p>
                </div>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={!valid} loading={pending}>
              {confirmar ? "Sí, confirmar y cerrar caja" : "Cerrar caja"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CierreForzadoDialog({
  open,
  onOpenChange,
  sesion,
  onClosed,
}: CerrarProps) {
  const [contado, setContado] = React.useState("");
  const [fondo, setFondo] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [pin, setPin] = React.useState("");
  const { pending, exec } = useAction();

  const c = toNum(contado);
  const f = fondo === "" ? 0 : toNum(fondo);
  const errFondo = Number.isFinite(c) && Number.isFinite(f) && f > c ? "No puede superar el efectivo contado." : null;
  const valid =
    contado !== "" &&
    Number.isFinite(c) &&
    c >= 0 &&
    Number.isFinite(f) &&
    f >= 0 &&
    !errFondo &&
    motivo.trim().length >= 5 &&
    pin.length >= 4;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    exec(
      () =>
        forzarCierreCaja({
          montoFinalReal: round2(c),
          fondoParaSiguiente: round2(f),
          motivo: motivo.trim(),
          pin,
        }),
      {
        success: "Cierre forzado completado exitosamente",
        onSuccess: onClosed,
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="size-5" /> Cierre forzado de contingencia
            </DialogTitle>
            <DialogDescription>
              Cierra administrativamente la caja abierta de <strong>{sesion.username}</strong> (turno {sesion.turno}).
              Esta acción requiere autorización con PIN de Administrador.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
              ⚠️ <strong>Uso de emergencia:</strong> Utiliza esta opción si el cajero anterior se retiró sin cerrar su turno. Permite auditar el dinero actual en el cajón y desbloquear el sistema para el nuevo turno.
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Efectivo físico encontrado (S/)" required hint="Dinero real contado en el cajón.">
                <Input
                  inputMode="decimal"
                  filterMode="decimal"
                  value={contado}
                  onChange={(e) => setContado(soloDecimales(e.target.value))}
                  placeholder="0.00"
                  className="tabular text-right font-semibold"
                  autoFocus
                />
              </Field>
              <Field label="Fondo dejado para nuevo turno (S/)" error={errFondo} hint="Monto con el que iniciará el nuevo cajero.">
                <Input
                  inputMode="decimal"
                  filterMode="decimal"
                  value={fondo}
                  onChange={(e) => setFondo(soloDecimales(e.target.value))}
                  placeholder="0.00"
                  className="tabular text-right"
                />
              </Field>
            </div>

            <Field label="Motivo del cierre forzado" required>
              <Textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Ej: Empleado del turno mañana se retiró sin cerrar caja..."
              />
            </Field>

            <Field label="PIN de administrador" required hint="Un administrador debe validar y autorizar esta contingencia.">
              <Input
                type="password"
                inputMode="numeric"
                filterMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(soloNumeros(e.target.value))}
                className="font-mono tracking-[0.4em]"
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={!valid} loading={pending}>
              Autorizar y cerrar turno
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CierreResultDialog({
  resultado,
  onOpenChange,
}: {
  resultado: CierreResultado | null;
  onOpenChange: (o: boolean) => void;
}) {
  const ui = resultado ? ESTADO_SESION_UI[resultado.estado] : null;
  const Icon = resultado?.estado === "CUADRADA" ? CheckCircle2 : resultado?.estado === "FALTANTE" ? TrendingDown : TrendingUp;
  return (
    <Dialog open={!!resultado} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        {resultado && ui && (
          <>
            <DialogHeader>
              <DialogTitle>Resultado del cierre</DialogTitle>
              <DialogDescription>Turno {resultado.turno} · sesión #{resultado.id}</DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-4">
              <div
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-5 text-center",
                  ui.tone === "success" && "border-success/30 bg-success/5 text-success",
                  ui.tone === "danger" && "border-destructive/30 bg-destructive/5 text-destructive",
                  ui.tone === "warning" && "border-warning/40 bg-warning/10 text-warning",
                )}
              >
                <Icon className="size-8" />
                <p className="text-lg font-semibold">Caja {ui.label.toLowerCase()}</p>
                <p className="tabular text-2xl font-semibold">
                  {resultado.diferencia > 0 ? "+" : ""}
                  {formatMoney(resultado.diferencia)}
                </p>
              </div>
              <dl className="grid gap-2 text-sm">
                <Row label="Efectivo esperado" value={formatMoney(resultado.montoFinalEsperado)} />
                <Row label="Efectivo contado" value={formatMoney(resultado.montoFinalReal)} />
                <Row
                  label="Diferencia"
                  value={formatMoney(resultado.diferencia)}
                  className={resultado.diferencia < 0 ? "text-destructive" : resultado.diferencia > 0 ? "text-warning" : "text-success"}
                />
                <Row label="Fondo para siguiente turno" value={formatMoney(resultado.fondoParaSiguiente)} />
              </dl>
            </DialogBody>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Entendido</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex justify-between border-b pb-2 last:border-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular font-semibold", className)}>{value}</dd>
    </div>
  );
}
