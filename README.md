# THE JUNGLE · Sistema de gestión de gimnasio

Aplicación web para administrar el gimnasio **The Jungle**: socios, membresías, control de acceso, punto de venta,
inventario, caja por turnos, facturación electrónica SUNAT, solicitudes online y un catálogo/tienda pública.

Reemplaza al sistema anterior (backend Java/Spring `../gym-backend` + frontend React/Vite `../gym-frontend`)
en **una sola aplicación Next.js** sobre **PostgreSQL**. Los datos del sistema anterior (MySQL `gym_db`) se migran
con un script incluido (ver [Base de datos](#base-de-datos)).

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions, Route Handlers) |
| UI | React 19, Tailwind CSS v4, componentes estilo shadcn/ui sobre Radix UI, lucide-react, sonner |
| Datos | Prisma 7 (`prisma-client` + adaptador `@prisma/adapter-pg`) sobre PostgreSQL |
| Autenticación | JWT HS256 (`jose`) en cookie httpOnly, contraseñas y PIN con `bcryptjs` |
| Validación | zod 4 |
| Imágenes | `sharp` (redimensionado + conversión a WEBP) |
| Correo | nodemailer (SMTP Brevo) |
| Reportes | jsPDF, xlsx, recharts |

## Funcionalidades por módulo

- **Dashboard**: KPIs del día/mes, ingresos, asistencias, vencimientos próximos y alertas de stock.
- **Control de acceso**: registro de ingresos por DNI con validación de vigencia, deuda y congelamiento.
- **Socios**: ficha completa, consulta automática de DNI/RUC, historial de suscripciones, pagos y asistencias.
- **Suscripciones**: venta de planes (pago total o en cuotas), cobro de cuotas, congelamiento / descongelamiento, anulación.
- **Planes**: precios, cuotas, duración, políticas de congelamiento y visibilidad en el catálogo.
- **Punto de venta**: carrito, pagos mixtos, boleta / factura electrónica / nota de venta, ticket imprimible.
- **Productos e inventario**: categorías, stock mínimo, vencimientos y **kardex** de todos los movimientos.
- **Ventas**: historial, filtros, anulación con devolución y registro de auditoría.
- **Caja**: apertura / cierre por turnos, egresos, retiros autorizados con PIN de administrador, arqueo.
- **Solicitudes online**: aprobación / rechazo de planes y pedidos hechos desde el catálogo (con comprobante de pago).
- **Catálogo web** (`/configuracion`): logo, datos de pago (Yape / cuenta bancaria / CCI), slider de banners y planes visibles.
- **Tienda pública** (`/catalogo`, sin login): productos con buscador y carrito, planes, checkout con Yape / transferencia
  y captura del comprobante; entrega un código `SOL-<id>` para recoger en recepción.
- **Personal y roles** (`/personal`): usuarios, restablecimiento de contraseña, PIN de administrador, activación /
  desactivación y **matriz de permisos por rol** editable.

## Requisitos

- Node.js 20.9 o superior
- PostgreSQL 14+ (probado con PostgreSQL 18)
- Solo para migrar datos del sistema anterior: acceso a su MySQL, o el volcado `.sql` más un MySQL donde cargarlo

## Instalación

```bash
npm install          # ejecuta también "prisma generate" (postinstall)
cp .env.example .env # y completar los valores
npm run dev          # http://localhost:3000
```

> **Redes corporativas con inspección TLS** (proxy que reemplaza certificados): si `npm install` o la descarga
> de binarios (Prisma, sharp) fallan con `SELF_SIGNED_CERT_IN_CHAIN` / `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`,
> registra el certificado raíz de la empresa:
>
> ```bash
> npm config set cafile C:\ruta\a\corp-ca.pem
> # y para procesos Node (descargas de engines/binarios):
> set NODE_EXTRA_CA_CERTS=C:\ruta\a\corp-ca.pem
> ```

## Configuración (`.env`)

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | `postgresql://usuario:clave@host:5432/gym_db` |
| `MYSQL_URL` | Solo para la migración: BD MySQL de origen, `mysql://usuario:clave@host:3306/gym_db` |
| `AUTH_SECRET` | Secreto para firmar la sesión (mínimo 32 caracteres, aleatorio) |
| `AUTH_SESSION_HOURS` | Duración de la sesión en horas (por defecto 10) |
| `APP_URL` | URL pública de la aplicación |
| `FACTURACION_API_URL`, `FACTURACION_API_KEY`, `FACTURACION_RUC_EMISOR` | Facturación electrónica (miapi.cloud) |
| `CONSULTA_API_DNI`, `CONSULTA_API_RUC`, `CONSULTA_API_TOKEN` | Consulta de DNI / RUC |
| `RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_SECONDS` | Límite de peticiones por IP (login, consultas, solicitudes públicas) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_FROM_NAME` | Correo saliente |
| `CRON_SECRET` | Token requerido por las rutas `/api/cron/*` |
| `NEXT_PUBLIC_GYM_NOMBRE`, `NEXT_PUBLIC_GYM_RUC`, `NEXT_PUBLIC_GYM_DIRECCION` | Datos impresos en tickets y en la tienda |
| `SEED_ADMIN_PASSWORD` | Contraseña del usuario `admin` creado por el seed (solo si no hay usuarios) |

## Base de datos

La aplicación usa **PostgreSQL**. El esquema (`prisma/schema.prisma`) conserva los mismos nombres de tablas y
columnas del sistema anterior (`@@map` / `@map`), lo que permite copiar los datos tal cual.

### Base de datos nueva (sin datos previos)

```bash
createdb -U postgres gym_db   # o desde pgAdmin
npx prisma db push            # crea las tablas
npm run db:seed               # permisos, roles, categorías, configuración y usuario admin
```

### Migrar los datos del sistema anterior (MySQL → PostgreSQL)

El script `prisma/migrar-mysql-a-postgres.ts` copia **todas** las tablas conservando los IDs, ajusta las
secuencias de PostgreSQL y trabaja en una única transacción (si algo falla, PostgreSQL queda como estaba).
Acepta tanto la estructura original de Hibernate (columnas `BIT(1)`, columnas obsoletas) como la ya ajustada:
copia solo las columnas que existen en ambos lados e informa las omitidas. Se niega a ejecutarse si el destino
ya tiene datos (usa `--reemplazar` para vaciarlo antes). **Nunca modifica el MySQL de origen.**

1. Crea la base vacía en PostgreSQL y sus tablas:
   ```bash
   createdb -U postgres gym_db
   npx prisma db push
   ```
2. En `.env`, `DATABASE_URL` apunta a PostgreSQL y `MYSQL_URL` al MySQL de origen:
   ```env
   DATABASE_URL="postgresql://postgres:clave@localhost:5432/gym_db"
   MYSQL_URL="mysql://root:clave@localhost:3306/gym_db"
   ```
   Si solo tienes el volcado `.sql`, cárgalo primero en cualquier MySQL (por ejemplo el de Laragon) y apunta
   `MYSQL_URL` a esa base.
3. Copia los datos, completa el catálogo base y cifra los PIN heredados (los dos últimos son idempotentes):
   ```bash
   npm run db:migrar-mysql
   npm run db:seed
   npx tsx prisma/migrar-pines.ts
   ```
4. Comprueba los totales (deben coincidir en ambas bases), por ejemplo:
   ```sql
   SELECT COUNT(*) FROM socios;  SELECT SUM(total) FROM ventas;  SELECT COUNT(*) FROM suscripciones WHERE activo;
   ```

Notas:
- Columnas obsoletas del sistema anterior que **no** se copian: `usuarios.rol`, `usuarios.permisos`,
  `usuarios.bloqueado_hasta`, `productos.categoria` y `configuracion_web.whatsapp_number` (reemplazadas por
  `rol_id`, la tabla `rol_permiso` y `categoria_id`). Las tablas históricas `cierres_caja` y `egresos` sí se copian.
- Las fechas se copian exactamente (hora de Lima, sin zona horaria), igual que las guardaba el sistema anterior.
- Las búsquedas por nombre no distinguen mayúsculas/minúsculas (`mode: "insensitive"`).

> ⚠️ Haz siempre un respaldo antes de tocar producción: `pg_dump -U postgres -Fc gym_db > gym_db.dump`

### Migrar imágenes subidas del sistema anterior

Las imágenes se guardan en la carpeta `uploads/` (en la raíz del proyecto) y se sirven desde `/api/uploads/<archivo>`.

```bash
# desde la carpeta gym-app
cp -r ../gym-backend/uploads/* uploads/
```

El backend anterior guardaba URLs absolutas (`https://<servidor-anterior>/api/uploads/<archivo>`), que seguirán
funcionando mientras ese servidor siga accesible. Para que pasen a servirse desde la nueva aplicación (tras copiar
los archivos), conviértelas en rutas relativas — **con respaldo previo**:

```sql
UPDATE productos     SET imagen_url      = substring(imagen_url      from '/api/uploads/.*$') WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE membresias    SET imagen_url      = substring(imagen_url      from '/api/uploads/.*$') WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE slider_web    SET imagen_url      = substring(imagen_url      from '/api/uploads/.*$') WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE configuracion_web SET logo_url    = substring(logo_url        from '/api/uploads/.*$') WHERE logo_url        LIKE 'http%/api/uploads/%';
UPDATE solicitudes_membresia SET comprobante_url = substring(comprobante_url from '/api/uploads/.*$') WHERE comprobante_url LIKE 'http%/api/uploads/%';
UPDATE solicitudes_producto  SET comprobante_url = substring(comprobante_url from '/api/uploads/.*$') WHERE comprobante_url LIKE 'http%/api/uploads/%';
```

Hazlo solo para archivos que realmente existan en `uploads/`; si no, la imagen quedará rota.
Las imágenes nuevas se validan, se redimensionan (máx. 1200 px) y se guardan como WEBP.

## Tareas programadas (cron)

| Ruta | Frecuencia | Qué hace |
| --- | --- | --- |
| `GET /api/cron/solicitudes` | cada hora (`0 * * * *`) | Rechaza pedidos online pendientes con más de 24 h y libera su stock; descongela suscripciones cuyo congelamiento terminó |
| `GET /api/cron/alertas-vencimiento` | diario 08:00 Lima (`0 13 * * *` UTC) | Envía correo a socios cuyo plan vence en exactamente 5 días hábiles |

Ambas exigen la cabecera `Authorization: Bearer <CRON_SECRET>` (401 si no coincide, 500 si `CRON_SECRET` no está definido).

- **Vercel**: `vercel.json` ya declara los crons; Vercel envía la cabecera automáticamente cuando `CRON_SECRET`
  está configurado como variable de entorno del proyecto.
- **Servidor propio (Linux)**:
  ```cron
  0 * * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://tu-dominio/api/cron/solicitudes
  0 8 * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://tu-dominio/api/cron/alertas-vencimiento
  ```
  (con la zona horaria del servidor en `America/Lima`).
- **Windows**: Programador de tareas ejecutando `curl` con los mismos parámetros.

## Despliegue

```bash
npm run build   # prisma generate + next build
npm start
```

- **Imágenes subidas**: se escriben en disco (`uploads/`). Se necesita **almacenamiento persistente** (VPS, volumen
  Docker, disco del servidor). En plataformas serverless como **Vercel** el disco es efímero: usa un almacenamiento
  externo (S3, Cloudflare R2, Vercel Blob) adaptando `src/server/uploads.ts`.
- El rate limiting es en memoria (por instancia). Para varias instancias, reemplazarlo por Redis / Upstash.
- Configura `AUTH_SECRET` y `CRON_SECRET` con valores largos y aleatorios; sirve la app siempre por HTTPS.
- Excluye `uploads/` y `.env` del control de versiones.

## Mejoras respecto al sistema anterior

**Errores corregidos**
- Doble conteo de montos en el resumen / cierre de caja.
- El PIN de administrador se guardaba en **texto plano** al crear usuarios: ahora siempre se cifra con bcrypt y
  cambiarlo exige el PIN actual.
- Endpoints públicos exponían **hashes de contraseñas y descriptores faciales** de socios: la API pública ahora
  devuelve solo el nombre, y nunca se envían hashes al navegador.
- Error del nombre de usuario guardado en `localStorage` (la sesión ahora vive en una cookie httpOnly firmada y el
  usuario se recarga desde la BD en cada petición: desactivar un usuario o cambiar permisos tiene efecto inmediato).
- **Stock a prueba de concurrencia**: descuentos atómicos dentro de transacciones (no se vende stock inexistente).
- **Kardex** de todos los movimientos de inventario (ventas, anulaciones, ajustes, reservas y liberaciones de pedidos online).
- Precios de pedidos online recalculados en el servidor (el cliente no puede alterar el total).

**Nuevas capacidades**
- Gestión de **roles y permisos** desde la interfaz (matriz por módulo), creación de roles personalizados.
- Protección para no desactivar al último administrador ni a uno mismo.
- Subidas de imágenes validadas por firma binaria, redimensionadas y re-codificadas (elimina metadatos EXIF).
- Rate limiting en login, consultas DNI/RUC, subidas y solicitudes públicas.
- Tienda pública moderna con carrito persistente y checkout guiado.
- Interfaz unificada, responsive, con modo oscuro y paleta de comandos (`Ctrl + K`).

## Credenciales por defecto

En una base **sin usuarios**, el seed crea:

- **Usuario:** `admin`
- **Contraseña:** el valor de `SEED_ADMIN_PASSWORD` en `.env`

Al ingresar por primera vez: cambia la contraseña (menú de usuario → *Cambiar contraseña*) y asigna un **PIN de
administrador** en *Personal y roles* (necesario para autorizar retiros de caja).

Si migraste los datos del sistema anterior, los usuarios y contraseñas actuales siguen funcionando (mismos hashes bcrypt).

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Compilación y ejecución en producción |
| `npm run typecheck` | Verificación de tipos |
| `npm run lint` | ESLint |
| `npm run db:generate` | Genera el cliente Prisma |
| `npm run db:push` | Sincroniza el esquema con la BD (**no usar en producción sin backup**) |
| `npm run db:pull` | Introspección de la BD |
| `npm run db:seed` | Datos iniciales idempotentes |
| `npm run db:studio` | Prisma Studio |
