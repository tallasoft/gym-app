# THE JUNGLE · Sistema de gestión de gimnasio

Aplicación web para administrar el gimnasio **The Jungle**: socios, membresías, control de acceso, punto de venta,
inventario, caja por turnos, facturación electrónica SUNAT, solicitudes online y un catálogo/tienda pública.

Reemplaza al sistema anterior (backend Java/Spring `../gym-backend` + frontend React/Vite `../gym-frontend`)
en **una sola aplicación Next.js**, reutilizando la **misma base de datos MySQL** (`gym_db`).

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions, Route Handlers) |
| UI | React 19, Tailwind CSS v4, componentes estilo shadcn/ui sobre Radix UI, lucide-react, sonner |
| Datos | Prisma 7 (`prisma-client` + adaptador `@prisma/adapter-mariadb`) sobre MySQL / MariaDB |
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
- MySQL 8 / MariaDB 10.6+ (puede ser la BD existente `gym_db`)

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
| `DATABASE_URL` | `mysql://usuario:clave@host:3306/gym_db` |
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

### Usar la BD existente (`gym_db` del sistema anterior)

El esquema `prisma/schema.prisma` está **mapeado 1:1** a las tablas y columnas creadas por Hibernate
(`@@map` / `@map`), por lo que la aplicación puede apuntar directamente a la base actual sin migrar datos.

La BD heredada necesita un ajuste de estructura (probado con el volcado `old_db/gym_db.sql`):
convierte las columnas `BIT(1)` a booleanos, `BIGINT` a `INT`, renombra índices/FKs de Hibernate y **elimina 5
columnas obsoletas** (`usuarios.rol`, `usuarios.permisos`, `usuarios.bloqueado_hasta`, `productos.categoria`,
`configuracion_web.whatsapp_number`). `usuarios.rol` es `NOT NULL` sin valor por defecto, así que sin quitarla no se
podrían crear usuarios. Las tablas históricas `cierres_caja` y `egresos` se conservan.

1. **Haz un backup** antes de cualquier cosa:
   ```bash
   mysqldump -u root -p --routines --single-transaction gym_db > gym_db_backup.sql
   ```
2. Importa el volcado en una base **nueva** (así el original queda intacto) y apunta `DATABASE_URL` a ella:
   ```bash
   mysql -u root -p -e "CREATE DATABASE gym_db_legacy CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
   mysql -u root -p --default-character-set=utf8mb4 gym_db_legacy < gym_db_backup.sql
   ```
3. Genera y revisa el script de ajuste (no modifica nada), luego aplícalo:
   ```bash
   npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script -o ajuste.sql
   mysql -u root -p --default-character-set=utf8mb4 gym_db_legacy < ajuste.sql
   ```
   Al volver a ejecutar el `migrate diff` debe responder `This is an empty migration.`
4. Sincroniza permisos, roles base, categorías y el producto interno de membresías (idempotente):
   ```bash
   npm run db:seed
   ```
5. Cifra los PIN de administrador que el sistema anterior guardó en texto plano (idempotente; el PIN no cambia):
   ```bash
   npx tsx prisma/migrar-pines.ts
   ```

> ⚠️ **No ejecutes `npx prisma db push` contra producción sin backup.** Podría alterar tipos de columnas o índices
> heredados. Si necesitas aplicar cambios de esquema, pruébalos primero en una copia de la base.

### Base de datos nueva

```bash
npx prisma db push   # crea las tablas
npm run db:seed      # permisos, roles, categorías, configuración y usuario admin
```

### Migrar imágenes subidas del sistema anterior

Las imágenes se guardan en la carpeta `uploads/` (en la raíz del proyecto) y se sirven desde `/api/uploads/<archivo>`.

```bash
# desde la carpeta gym-app
cp -r ../gym-backend/uploads/* uploads/
```

El backend anterior guardaba URLs absolutas (`http://<servidor-anterior>/api/uploads/<archivo>`), que seguirán
funcionando mientras ese servidor siga accesible. Para que pasen a servirse desde la nueva aplicación (tras copiar
los archivos), conviértelas en rutas relativas — **con backup previo**:

```sql
UPDATE productos     SET imagen_url      = SUBSTRING(imagen_url,      LOCATE('/api/uploads/', imagen_url))      WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE membresias    SET imagen_url      = SUBSTRING(imagen_url,      LOCATE('/api/uploads/', imagen_url))      WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE slider_web    SET imagen_url      = SUBSTRING(imagen_url,      LOCATE('/api/uploads/', imagen_url))      WHERE imagen_url      LIKE 'http%/api/uploads/%';
UPDATE configuracion_web SET logo_url    = SUBSTRING(logo_url,        LOCATE('/api/uploads/', logo_url))        WHERE logo_url        LIKE 'http%/api/uploads/%';
UPDATE solicitudes_membresia SET comprobante_url = SUBSTRING(comprobante_url, LOCATE('/api/uploads/', comprobante_url)) WHERE comprobante_url LIKE 'http%/api/uploads/%';
UPDATE solicitudes_producto  SET comprobante_url = SUBSTRING(comprobante_url, LOCATE('/api/uploads/', comprobante_url)) WHERE comprobante_url LIKE 'http%/api/uploads/%';
```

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
  devuelve solo nombre y teléfono, y nunca se envían hashes al navegador.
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

Si usas la BD existente, los usuarios y contraseñas actuales siguen funcionando (mismos hashes bcrypt).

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
