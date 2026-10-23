"use client";

import * as React from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserX,
  Users,
  Wand2,
} from "lucide-react";
import {
  crearRol,
  crearUsuario,
  editarUsuario,
  guardarPermisosRol,
  restablecerPassword,
  setRolActivo,
  setUsuarioActivo,
} from "@/actions/personal";
import { PageHeader } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { useCan, useEmpresa } from "@/components/app/app-shell";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Checkbox, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { MODULO_LABEL, PERMISOS, ROL_ADMIN } from "@/lib/permissions";
import { formatDate } from "@/lib/dates";
import { cn, initials } from "@/lib/utils";

export type UsuarioRow = {
  id: number;
  username: string;
  activo: boolean;
  rolId: number;
  rol: string;
  tienePin: boolean;
  creadoPor: string | null;
  fechaCreacion: Date | null;
};

export type RolRow = {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  usuarios: number;
  permisos: string[];
};

const OBLIGATORIOS_ADMIN = ["personal:ver", "personal:editar"];

export function PersonalView({ meId, usuarios, roles }: { meId: number; usuarios: UsuarioRow[]; roles: RolRow[] }) {
  const activos = usuarios.filter((u) => u.activo).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal y roles"
        description={`${usuarios.length} usuarios registrados · ${activos} activos · ${roles.length} roles`}
      />
      <Tabs defaultValue="usuarios" className="space-y-4">
        <TabsList>
          <TabsTrigger value="usuarios">
            <Users /> Usuarios
          </TabsTrigger>
          <TabsTrigger value="roles">
            <ShieldCheck /> Roles y permisos
          </TabsTrigger>
        </TabsList>
        <TabsContent value="usuarios">
          <UsuariosTab meId={meId} usuarios={usuarios} roles={roles} />
        </TabsContent>
        <TabsContent value="roles">
          <RolesTab roles={roles} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ───────────────────────────── Usuarios ─────────────────────────────

type Filtro = "todos" | "activos" | "inactivos";

function UsuariosTab({ meId, usuarios, roles }: { meId: number; usuarios: UsuarioRow[]; roles: RolRow[] }) {
  const can = useCan();
  const { slug } = useEmpresa();
  const { pending, exec } = useAction();
  const [filtro, setFiltro] = React.useState<Filtro>("activos");
  const [editando, setEditando] = React.useState<UsuarioRow | null>(null);
  const [creando, setCreando] = React.useState(false);
  const [reset, setReset] = React.useState<UsuarioRow | null>(null);
  const [toggle, setToggle] = React.useState<UsuarioRow | null>(null);

  const data = React.useMemo(
    () => usuarios.filter((u) => (filtro === "todos" ? true : filtro === "activos" ? u.activo : !u.activo)),
    [usuarios, filtro],
  );

  const columns: Column<UsuarioRow>[] = [
    {
      key: "username",
      header: "Usuario",
      sort: (u) => u.username.toLowerCase(),
      cell: (u) => (
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {initials(u.username.replace(/[._]/g, " "))}
          </div>
          <div className="min-w-0">
            <p className="font-medium">
              {u.username}
              {/* Usuario completo con el que inicia sesión */}
              <span className="font-normal text-muted-foreground">@{slug}</span>
              {u.id === meId && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(tú)</span>}
            </p>
            {u.creadoPor && <p className="text-xs text-muted-foreground">Creado por {u.creadoPor}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "rol",
      header: "Rol",
      sort: (u) => u.rol,
      cell: (u) => <Badge tone={u.rol === ROL_ADMIN ? "info" : "muted"}>{u.rol}</Badge>,
    },
    {
      key: "estado",
      header: "Estado",
      sort: (u) => (u.activo ? 1 : 0),
      cell: (u) => (
        <Badge tone={u.activo ? "success" : "danger"} dot>
          {u.activo ? "Activo" : "Inactivo"}
        </Badge>
      ),
    },
    {
      key: "pin",
      header: "PIN admin",
      hideOnMobile: true,
      cell: (u) =>
        u.rol === ROL_ADMIN ? (
          u.tienePin ? (
            <span className="inline-flex items-center gap-1 text-xs text-success">
              <Lock className="size-3.5" /> Configurado
            </span>
          ) : (
            <Badge tone="warning">Sin PIN</Badge>
          )
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "fecha",
      header: "Creación",
      hideOnMobile: true,
      sort: (u) => (u.fechaCreacion ? new Date(u.fechaCreacion) : null),
      cell: (u) => <span className="text-muted-foreground">{formatDate(u.fechaCreacion)}</span>,
    },
    {
      key: "acciones",
      header: "",
      align: "right",
      cell: (u) => {
        const puedeEditar = can("personal:editar");
        const puedeDesactivar = can("personal:desactivar") && u.id !== meId;
        if (!puedeEditar && !puedeDesactivar) return null;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Acciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {puedeEditar && (
                <>
                  <DropdownMenuItem onSelect={() => setEditando(u)}>
                    <Pencil /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setReset(u)}>
                    <KeyRound /> Restablecer contraseña
                  </DropdownMenuItem>
                </>
              )}
              {puedeDesactivar && (
                <>
                  {puedeEditar && <DropdownMenuSeparator />}
                  {u.activo ? (
                    <DropdownMenuItem variant="destructive" onSelect={() => setToggle(u)}>
                      <UserX /> Desactivar
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => setToggle(u)}>
                      <UserCheck /> Reactivar
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        data={data}
        columns={columns}
        rowKey={(u) => u.id}
        searchText={(u) => `${u.username} ${u.rol}`}
        searchPlaceholder="Buscar por usuario o rol…"
        initialSort={{ key: "username", dir: "asc" }}
        emptyTitle="No hay usuarios"
        toolbar={
          <>
            <Segmented<Filtro>
              value={filtro}
              onChange={setFiltro}
              options={[
                { value: "activos", label: "Activos", count: usuarios.filter((u) => u.activo).length },
                { value: "inactivos", label: "Inactivos", count: usuarios.filter((u) => !u.activo).length },
                { value: "todos", label: "Todos", count: usuarios.length },
              ]}
            />
            {can("personal:crear") && (
              <Button onClick={() => setCreando(true)}>
                <Plus /> Nuevo usuario
              </Button>
            )}
          </>
        }
      />

      <UsuarioDialog
        open={creando || !!editando}
        usuario={editando}
        roles={roles}
        esYo={editando?.id === meId}
        onOpenChange={(o) => {
          if (!o) {
            setCreando(false);
            setEditando(null);
          }
        }}
      />

      <ResetPasswordDialog usuario={reset} onOpenChange={(o) => !o && setReset(null)} />

      <Dialog open={!!toggle} onOpenChange={(o) => !o && setToggle(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{toggle?.activo ? "Desactivar usuario" : "Reactivar usuario"}</DialogTitle>
            <DialogDescription>
              {toggle?.activo
                ? `"${toggle?.username}" ya no podrá iniciar sesión en el sistema.`
                : `"${toggle?.username}" podrá volver a iniciar sesión con su contraseña actual.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToggle(null)}>
              Cancelar
            </Button>
            <Button
              variant={toggle?.activo ? "destructive" : "default"}
              loading={pending}
              onClick={() =>
                toggle &&
                exec(() => setUsuarioActivo(toggle.id, !toggle.activo), {
                  success: toggle.activo ? "Usuario desactivado" : "Usuario reactivado",
                  onSuccess: () => setToggle(null),
                })
              }
            >
              {toggle?.activo ? "Desactivar" : "Reactivar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  withGenerator,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  withGenerator?: boolean;
}) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="new-password"
          className="pr-9"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
          aria-label={show ? "Ocultar" : "Mostrar"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {withGenerator && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Generar contraseña segura"
          title="Generar contraseña segura"
          onClick={() => {
            onChange(generarPassword());
            setShow(true);
          }}
        >
          <Wand2 />
        </Button>
      )}
    </div>
  );
}

function generarPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@$!%*?&._-"];
  const rnd = (n: number) => {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
  };
  const chars = sets.map((s) => s[rnd(s.length)]);
  const all = sets.join("");
  while (chars.length < 12) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const PWD_HINT = "Mínimo 8 caracteres con mayúscula, minúscula, número y símbolo (@$!%*?&._-).";

function UsuarioDialog({
  open,
  usuario,
  roles,
  esYo,
  onOpenChange,
}: {
  open: boolean;
  usuario: UsuarioRow | null;
  roles: RolRow[];
  esYo: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Se desmonta al cerrar y se re-monta por usuario: el estado inicial sale de las props. */}
        <UsuarioForm key={usuario?.id ?? "nuevo"} usuario={usuario} roles={roles} esYo={esYo} onOpenChange={onOpenChange} />
      </DialogContent>
    </Dialog>
  );
}

function UsuarioForm({
  usuario,
  roles,
  esYo,
  onOpenChange,
}: {
  usuario: UsuarioRow | null;
  roles: RolRow[];
  esYo: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const can = useCan();
  const { pending, exec } = useAction();
  const editMode = !!usuario;
  const rolesDisponibles = roles.filter((r) => r.activo || r.id === usuario?.rolId);
  const defaultRol = roles.find((r) => r.nombre !== ROL_ADMIN && r.activo)?.id ?? roles[0]?.id ?? 0;

  const [username, setUsername] = React.useState(usuario?.username ?? "");
  const [rolId, setRolId] = React.useState<number>(usuario?.rolId ?? defaultRol);
  const [activo, setActivo] = React.useState(usuario?.activo ?? true);
  const [password, setPassword] = React.useState("");
  const [pin, setPin] = React.useState("");
  const [pinActual, setPinActual] = React.useState("");

  const rolSel = roles.find((r) => r.id === rolId);
  const esAdmin = rolSel?.nombre === ROL_ADMIN;
  const pinRequerido = esAdmin && (!editMode || !usuario?.tienePin);
  const cambiaPinExistente = editMode && !!usuario?.tienePin && pin.length > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (editMode && usuario) {
      exec(
        () =>
          editarUsuario(usuario.id, {
            username,
            rolId,
            activo,
            password: password || undefined,
            pin: pin || undefined,
            pinActual: pinActual || undefined,
          }),
        { success: "Usuario actualizado", onSuccess: () => onOpenChange(false) },
      );
    } else {
      exec(() => crearUsuario({ username, password, rolId, pin: pin || undefined }), {
        success: "Usuario creado correctamente",
        onSuccess: () => onOpenChange(false),
      });
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <UserCog className="size-4 text-primary" />
          {editMode ? `Editar usuario` : "Nuevo usuario"}
        </DialogTitle>
        <DialogDescription>
          {editMode ? "Actualiza los datos de acceso del usuario." : "Crea una cuenta de acceso para un miembro del personal."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <Field label="Usuario" htmlFor="u-username" required hint="Mínimo 4 caracteres: letras, números, punto o guion bajo.">
          <Input
            id="u-username"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
            autoComplete="off"
            autoFocus
            placeholder="ej. maria.lopez"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rol" htmlFor="u-rol" required>
            <NativeSelect
              id="u-rol"
              value={rolId}
              onChange={(e) => setRolId(Number(e.target.value))}
              disabled={editMode && esYo}
            >
              {rolesDisponibles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                  {!r.activo ? " (inactivo)" : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {editMode && (
            <Field label="Estado">
              <label className="flex h-9 items-center gap-2.5 text-sm">
                <Switch
                  checked={activo}
                  onCheckedChange={setActivo}
                  disabled={esYo || (!can("personal:desactivar") && usuario?.activo)}
                />
                {activo ? "Activo" : "Inactivo"}
              </label>
            </Field>
          )}
        </div>

        <Field
          label={editMode ? "Nueva contraseña" : "Contraseña"}
          htmlFor="u-password"
          required={!editMode}
          hint={editMode ? `Déjalo vacío para mantener la actual. ${PWD_HINT}` : PWD_HINT}
        >
          <PasswordInput id="u-password" value={password} onChange={setPassword} withGenerator />
        </Field>

        {(esAdmin || usuario?.tienePin) && (
          <div className="grid gap-4 rounded-lg border bg-muted/30 p-4">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 size-4 text-primary" />
              <div>
                <p className="text-sm font-medium">PIN de administrador</p>
                <p className="text-xs text-muted-foreground">
                  Se usa para autorizar retiros de caja y operaciones sensibles. Se guarda cifrado.
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {editMode && usuario?.tienePin && (
                <Field label="PIN actual" htmlFor="u-pin-actual" hint="Requerido solo si cambias el PIN.">
                  <Input
                    id="u-pin-actual"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinActual}
                    onChange={(e) => setPinActual(e.target.value.replace(/\D/g, ""))}
                    autoComplete="off"
                    required={cambiaPinExistente}
                  />
                </Field>
              )}
              <Field
                label={editMode && usuario?.tienePin ? "Nuevo PIN" : "PIN"}
                htmlFor="u-pin"
                required={pinRequerido}
                hint="De 4 a 6 dígitos."
              >
                <Input
                  id="u-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  autoComplete="off"
                />
              </Field>
            </div>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {editMode ? "Guardar cambios" : "Crear usuario"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ResetPasswordDialog({
  usuario,
  onOpenChange: onOpenChangeProp,
}: {
  usuario: UsuarioRow | null;
  onOpenChange: (o: boolean) => void;
}) {
  const { pending, exec } = useAction();
  const [password, setPassword] = React.useState("");
  const onOpenChange = (o: boolean) => {
    if (!o) setPassword("");
    onOpenChangeProp(o);
  };

  return (
    <Dialog open={!!usuario} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!usuario) return;
            exec(() => restablecerPassword(usuario.id, password), {
              success: "Contraseña restablecida",
              onSuccess: () => onOpenChange(false),
            });
          }}
          className="flex min-h-0 flex-col"
        >
          <DialogHeader>
            <DialogTitle>Restablecer contraseña</DialogTitle>
            <DialogDescription>
              Asigna una nueva contraseña a <b>{usuario?.username}</b>. Compártela de forma segura.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Nueva contraseña" htmlFor="reset-pwd" required hint={PWD_HINT}>
              <PasswordInput id="reset-pwd" value={password} onChange={setPassword} withGenerator />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} disabled={!password}>
              <RotateCcw /> Restablecer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Roles ─────────────────────────────

const MODULOS = Array.from(new Set(PERMISOS.map((p) => p.modulo))).map((modulo) => ({
  modulo,
  label: MODULO_LABEL[modulo] ?? modulo,
  permisos: PERMISOS.filter((p) => p.modulo === modulo),
}));

function RolesTab({ roles }: { roles: RolRow[] }) {
  const can = useCan();
  const puedeEditar = can("personal:editar");
  const [selId, setSelId] = React.useState<number | null>(roles[0]?.id ?? null);
  const [creando, setCreando] = React.useState(false);
  const rol = roles.find((r) => r.id === selId) ?? roles[0] ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Card className="h-fit">
        <CardHeader>
          <div>
            <CardTitle>Roles</CardTitle>
            <CardDescription>Selecciona un rol para ver sus permisos.</CardDescription>
          </div>
          {puedeEditar && (
            <Button size="sm" variant="outline" onClick={() => setCreando(true)}>
              <Plus /> Nuevo
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-1.5">
          {roles.map((r) => (
            <div
              key={r.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelId(r.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelId(r.id)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition hover:bg-muted/50",
                rol?.id === r.id && "border-primary/40 bg-primary/5 ring-1 ring-primary/20",
                !r.activo && "opacity-60",
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <ShieldCheck className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.nombre}</p>
                <p className="text-xs text-muted-foreground">
                  {r.usuarios} usuario{r.usuarios === 1 ? "" : "s"} · {r.permisos.length} permisos
                </p>
              </div>
              {!r.activo && <Badge tone="muted">Inactivo</Badge>}
            </div>
          ))}
        </CardContent>
      </Card>

      {rol ? (
        // La key re-inicializa la selección al cambiar de rol o tras guardar (nuevos permisos del servidor).
        <RolPermisosCard key={`${rol.id}:${rol.activo}:${rol.permisos.join(",")}`} rol={rol} puedeEditar={puedeEditar} />
      ) : (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">No hay roles registrados.</CardContent>
        </Card>
      )}

      <NuevoRolDialog open={creando} onOpenChange={setCreando} onCreated={(id) => setSelId(id)} />
    </div>
  );
}

function RolPermisosCard({ rol, puedeEditar }: { rol: RolRow; puedeEditar: boolean }) {
  const { pending, exec } = useAction();
  const [seleccion, setSeleccion] = React.useState<Set<string>>(() => new Set(rol.permisos));

  const esAdmin = rol.nombre === ROL_ADMIN;
  const original = new Set(rol.permisos);
  const dirty = seleccion.size !== original.size || [...seleccion].some((c) => !original.has(c));

  function toggle(codigo: string, value: boolean) {
    if (esAdmin && OBLIGATORIOS_ADMIN.includes(codigo)) return;
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (value) next.add(codigo);
      else next.delete(codigo);
      return next;
    });
  }

  function toggleModulo(codigos: string[], value: boolean) {
    setSeleccion((prev) => {
      const next = new Set(prev);
      for (const c of codigos) {
        if (!value && esAdmin && OBLIGATORIOS_ADMIN.includes(c)) continue;
        if (value) next.add(c);
        else next.delete(c);
      }
      return next;
    });
  }

  return (
    <Card>
      <CardHeader className="border-b pb-4">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            {rol.nombre}
            <Badge tone={rol.activo ? "success" : "muted"} dot>
              {rol.activo ? "Activo" : "Inactivo"}
            </Badge>
          </CardTitle>
          <CardDescription>{rol.descripcion || "Sin descripción"}</CardDescription>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {puedeEditar && !esAdmin && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={rol.activo}
                disabled={pending}
                onCheckedChange={(v) =>
                  exec(() => setRolActivo(rol.id, v), { success: v ? "Rol activado" : "Rol desactivado" })
                }
              />
              Activo
            </label>
          )}
          {puedeEditar && (
            <Button
              size="sm"
              disabled={!dirty}
              loading={pending}
              onClick={() =>
                exec(() => guardarPermisosRol(rol.id, [...seleccion]), {
                  success: (n) => `Permisos guardados (${n})`,
                })
              }
            >
              <Save /> Guardar
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {esAdmin && (
          <p className="mb-4 flex items-center gap-2 rounded-lg bg-info/10 px-3 py-2 text-xs text-info">
            <CheckCircle2 className="size-4" />
            Los permisos “Ver personal” y “Editar personal y roles” son obligatorios para {ROL_ADMIN}.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {MODULOS.map((m) => {
            const codigos = m.permisos.map((p) => p.codigo as string);
            const marcados = codigos.filter((c) => seleccion.has(c)).length;
            const todos = marcados === codigos.length;
            return (
              <div key={m.modulo} className="rounded-lg border">
                <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Checkbox
                      checked={todos ? true : marcados > 0 ? "indeterminate" : false}
                      disabled={!puedeEditar}
                      onCheckedChange={(v) => toggleModulo(codigos, v === true)}
                    />
                    {m.label}
                  </label>
                  <span className="tabular text-xs text-muted-foreground">
                    {marcados}/{codigos.length}
                  </span>
                </div>
                <div className="grid gap-0.5 p-2">
                  {m.permisos.map((p) => {
                    const bloqueado = esAdmin && OBLIGATORIOS_ADMIN.includes(p.codigo);
                    return (
                      <label
                        key={p.codigo}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50",
                          (bloqueado || !puedeEditar) && "cursor-default",
                        )}
                      >
                        <Checkbox
                          checked={seleccion.has(p.codigo)}
                          disabled={!puedeEditar || bloqueado}
                          onCheckedChange={(v) => toggle(p.codigo, v === true)}
                        />
                        <span className="flex-1">{p.nombre}</span>
                        <code className="hidden text-[11px] text-muted-foreground sm:inline">{p.codigo}</code>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function NuevoRolDialog({
  open,
  onOpenChange: onOpenChangeProp,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: number) => void;
}) {
  const { pending, exec } = useAction();
  const [nombre, setNombre] = React.useState("");
  const [descripcion, setDescripcion] = React.useState("");
  const onOpenChange = (o: boolean) => {
    if (!o) {
      setNombre("");
      setDescripcion("");
    }
    onOpenChangeProp(o);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            exec(() => crearRol({ nombre, descripcion }), {
              success: "Rol creado. Ahora asígnale permisos.",
              onSuccess: (id) => {
                onCreated(id);
                onOpenChange(false);
              },
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Nuevo rol</DialogTitle>
            <DialogDescription>El rol se crea sin permisos; asígnalos luego en la matriz.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <Field label="Nombre" htmlFor="rol-nombre" required hint="Se guardará en mayúsculas, ej. ENTRENADOR.">
              <Input
                id="rol-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value.toUpperCase())}
                autoFocus
                maxLength={100}
              />
            </Field>
            <Field label="Descripción" htmlFor="rol-desc">
              <Textarea id="rol-desc" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={255} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} disabled={nombre.trim().length < 3}>
              Crear rol
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
