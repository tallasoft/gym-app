"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  ExternalLink,
  GalleryHorizontal,
  ImageIcon,
  Layers,
  Palette,
  Plus,
  Save,
  Smartphone,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  crearSlider,
  eliminarSlider,
  guardarDatosPago,
  guardarLogo,
  setImagenPlan,
  setPlanEnCatalogo,
} from "@/actions/configuracion";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { ImageUpload } from "@/components/app/image-upload";
import { useAction } from "@/components/app/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/misc";
import { formatMoney } from "@/lib/utils";

type Config = {
  logoUrl: string | null;
  yapeNumber: string;
  yapeTitular: string;
  numeroCuenta: string;
  cuentaTitular: string;
  cciNumber: string;
};

type Slider = {
  id: number;
  imagenUrl: string;
  titulo: string | null;
  descripcion: string | null;
  enlaceUrl: string | null;
  textoBoton: string | null;
};

type Plan = {
  id: number;
  nombre: string;
  precio: number;
  duracionDias: number;
  descripcion: string | null;
  imagenUrl: string | null;
  mostrarEnCatalogo: boolean;
};

export function ConfiguracionView({ config, sliders, planes }: { config: Config; sliders: Slider[]; planes: Plan[] }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Catálogo web"
        description="Configura la tienda online pública: marca, medios de pago, banners y planes visibles."
        actions={
          <Button variant="outline" asChild>
            <Link href="/catalogo" target="_blank" rel="noopener">
              <ExternalLink /> Ver catálogo público
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-6">
          <MarcaCard logoUrl={config.logoUrl} />
          <PagoCard config={config} />
        </div>
        <div className="space-y-6">
          <SliderCard sliders={sliders} />
          <PlanesCard planes={planes} />
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-[18px]">
        {icon}
      </div>
      <div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </div>
    </div>
  );
}

// ───────────────────────────── Marca ─────────────────────────────

function MarcaCard({ logoUrl }: { logoUrl: string | null }) {
  const { exec } = useAction();
  return (
    <Card>
      <CardHeader>
        <SectionTitle icon={<Palette />} title="Marca" description="Logo mostrado en el catálogo y en el sistema." />
      </CardHeader>
      <CardContent>
        <ImageUpload
          value={logoUrl}
          folder="logo"
          onChange={(url) =>
            exec(() => guardarLogo(url), { success: url ? "Logo actualizado" : "Logo eliminado" })
          }
        />
      </CardContent>
    </Card>
  );
}

// ───────────────────────────── Datos de pago ─────────────────────────────

function PagoCard({ config }: { config: Config }) {
  const { pending, exec } = useAction();
  const [form, setForm] = React.useState({
    yapeNumber: config.yapeNumber,
    yapeTitular: config.yapeTitular,
    numeroCuenta: config.numeroCuenta,
    cuentaTitular: config.cuentaTitular,
    cciNumber: config.cciNumber,
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card>
      <CardHeader>
        <SectionTitle
          icon={<Wallet />}
          title="Datos de pago"
          description="Se muestran al cliente al confirmar un pedido o plan en el catálogo."
        />
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            exec(() => guardarDatosPago(form), { success: "Datos de pago guardados" });
          }}
        >
          <fieldset className="grid gap-4">
            <legend className="mb-3 flex items-center gap-2 text-sm font-medium">
              <Smartphone className="size-4 text-muted-foreground" /> Yape / Plin
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Número" htmlFor="yape-num" hint="9 dígitos">
                <Input
                  id="yape-num"
                  inputMode="numeric"
                  maxLength={9}
                  value={form.yapeNumber}
                  onChange={(e) => setForm((f) => ({ ...f, yapeNumber: e.target.value.replace(/\D/g, "") }))}
                  placeholder="987654321"
                />
              </Field>
              <Field label="Titular" htmlFor="yape-tit">
                <Input id="yape-tit" value={form.yapeTitular} onChange={set("yapeTitular")} maxLength={255} />
              </Field>
            </div>
          </fieldset>

          <fieldset className="grid gap-4 border-t pt-5">
            <legend className="sr-only">Cuenta bancaria</legend>
            <p className="flex items-center gap-2 text-sm font-medium">
              <Building2 className="size-4 text-muted-foreground" /> Cuenta bancaria
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="N° de cuenta" htmlFor="cta-num">
                <Input id="cta-num" value={form.numeroCuenta} onChange={set("numeroCuenta")} maxLength={30} placeholder="191-1234567-0-12" />
              </Field>
              <Field label="Titular" htmlFor="cta-tit">
                <Input id="cta-tit" value={form.cuentaTitular} onChange={set("cuentaTitular")} maxLength={255} />
              </Field>
            </div>
            <Field label="CCI" htmlFor="cci" hint="20 dígitos (transferencias interbancarias)">
              <Input
                id="cci"
                inputMode="numeric"
                maxLength={20}
                value={form.cciNumber}
                onChange={(e) => setForm((f) => ({ ...f, cciNumber: e.target.value.replace(/\D/g, "") }))}
              />
            </Field>
          </fieldset>

          <div className="flex justify-end">
            <Button type="submit" loading={pending}>
              <Save /> Guardar datos de pago
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

// ───────────────────────────── Slider ─────────────────────────────

function SliderCard({ sliders }: { sliders: Slider[] }) {
  const { pending, exec } = useAction();
  const [nuevo, setNuevo] = React.useState(false);
  const [borrar, setBorrar] = React.useState<Slider | null>(null);

  return (
    <Card>
      <CardHeader>
        <SectionTitle
          icon={<GalleryHorizontal />}
          title="Slider del catálogo"
          description="Banners rotativos en la portada de la tienda. Recomendado 1600×600 px."
        />
        <Button size="sm" onClick={() => setNuevo(true)}>
          <Plus /> Agregar
        </Button>
      </CardHeader>
      <CardContent>
        {sliders.length === 0 ? (
          <EmptyState
            icon={<ImageIcon />}
            title="Sin banners"
            description="Agrega al menos uno para darle vida a la portada del catálogo."
            className="rounded-lg border border-dashed py-10"
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {sliders.map((s, i) => (
              <div key={s.id} className="group overflow-hidden rounded-lg border bg-card">
                <div className="relative aspect-[16/7] bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.imagenUrl} alt={s.titulo ?? `Banner ${i + 1}`} className="size-full object-cover" />
                  <span className="absolute top-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    #{i + 1}
                  </span>
                  <Button
                    variant="destructive"
                    size="icon-sm"
                    className="absolute top-2 right-2 opacity-90"
                    aria-label="Eliminar banner"
                    onClick={() => setBorrar(s)}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="space-y-1 p-3">
                  <p className="truncate text-sm font-medium">{s.titulo || <span className="text-muted-foreground">Sin título</span>}</p>
                  {s.descripcion && <p className="line-clamp-2 text-xs text-muted-foreground">{s.descripcion}</p>}
                  {s.textoBoton && s.enlaceUrl && (
                    <p className="truncate text-xs text-primary">
                      {s.textoBoton} → {s.enlaceUrl}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <NuevoSliderDialog open={nuevo} onOpenChange={setNuevo} />

      <Dialog open={!!borrar} onOpenChange={(o) => !o && setBorrar(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Eliminar banner</DialogTitle>
            <DialogDescription>
              Se quitará “{borrar?.titulo || "Sin título"}” del slider del catálogo. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBorrar(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                borrar &&
                exec(() => eliminarSlider(borrar.id), { success: "Banner eliminado", onSuccess: () => setBorrar(null) })
              }
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const SLIDER_VACIO = { imagenUrl: null as string | null, titulo: "", descripcion: "", enlaceUrl: "", textoBoton: "" };

function NuevoSliderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Se desmonta al cerrar: el formulario inicia vacío en cada apertura. */}
        <NuevoSliderForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function NuevoSliderForm({ onDone }: { onDone: () => void }) {
  const onOpenChange = (o: boolean) => !o && onDone();
  const { pending, exec } = useAction();
  const [form, setForm] = React.useState(SLIDER_VACIO);

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!form.imagenUrl) return;
        const imagenUrl = form.imagenUrl;
        exec(() => crearSlider({ ...form, imagenUrl }), {
          success: "Banner agregado",
          onSuccess: () => onOpenChange(false),
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Nuevo banner</DialogTitle>
        <DialogDescription>Imagen horizontal con texto y botón opcionales.</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <Field label="Imagen" required>
          <ImageUpload value={form.imagenUrl} folder="slider" onChange={(url) => setForm((f) => ({ ...f, imagenUrl: url }))} />
        </Field>
        {form.imagenUrl && (
          <div className="aspect-[16/7] overflow-hidden rounded-lg border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={form.imagenUrl} alt="Vista previa" className="size-full object-cover" />
          </div>
        )}
        <Field label="Título" htmlFor="sl-titulo">
          <Input
            id="sl-titulo"
            value={form.titulo}
            maxLength={255}
            onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
            placeholder="¡Transforma tu cuerpo!"
          />
        </Field>
        <Field label="Descripción" htmlFor="sl-desc">
          <Textarea
            id="sl-desc"
            value={form.descripcion}
            maxLength={500}
            onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Enlace" htmlFor="sl-link" hint="Ej. /catalogo#planes o https://…">
            <Input
              id="sl-link"
              value={form.enlaceUrl}
              maxLength={255}
              onChange={(e) => setForm((f) => ({ ...f, enlaceUrl: e.target.value }))}
              placeholder="/catalogo#planes"
            />
          </Field>
          <Field label="Texto del botón" htmlFor="sl-btn">
            <Input
              id="sl-btn"
              value={form.textoBoton}
              maxLength={255}
              onChange={(e) => setForm((f) => ({ ...f, textoBoton: e.target.value }))}
              placeholder="Ver planes"
            />
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending} disabled={!form.imagenUrl}>
          Agregar banner
        </Button>
      </DialogFooter>
    </form>
  );
}

// ───────────────────────────── Planes ─────────────────────────────

function PlanesCard({ planes }: { planes: Plan[] }) {
  const { pending, exec } = useAction();
  const visibles = planes.filter((p) => p.mostrarEnCatalogo).length;

  return (
    <Card>
      <CardHeader>
        <SectionTitle
          icon={<Layers />}
          title="Planes en catálogo"
          description={`Planes disponibles que se ofrecen online · ${visibles} de ${planes.length} visibles.`}
        />
      </CardHeader>
      <CardContent>
        {planes.length === 0 ? (
          <EmptyState
            icon={<Layers />}
            title="No hay planes disponibles"
            description="Crea o activa planes en el módulo Planes para ofrecerlos en el catálogo."
            className="rounded-lg border border-dashed py-10"
          />
        ) : (
          <div className="divide-y rounded-lg border">
            {planes.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                <ImageUpload
                  value={p.imagenUrl}
                  folder="planes"
                  className="flex-1"
                  onChange={(url) => exec(() => setImagenPlan(p.id, url), { success: "Imagen del plan actualizada" })}
                />
                <div className="min-w-0 flex-1 sm:text-right">
                  <p className="truncate font-medium">{p.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="tabular font-medium text-foreground">{formatMoney(p.precio)}</span> · {p.duracionDias} días
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm sm:w-36 sm:justify-end">
                  {p.mostrarEnCatalogo ? <Badge tone="success">Visible</Badge> : <Badge tone="muted">Oculto</Badge>}
                  <Switch
                    checked={p.mostrarEnCatalogo}
                    disabled={pending}
                    aria-label={`Mostrar ${p.nombre} en el catálogo`}
                    onCheckedChange={(v) =>
                      exec(() => setPlanEnCatalogo(p.id, v), {
                        success: v ? "Plan visible en el catálogo" : "Plan oculto del catálogo",
                      })
                    }
                  />
                </label>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
