# Manual Completo: Flujo y Funcionamiento del Módulo de Caja

Este documento detalla la arquitectura, el flujo de operaciones, las medidas de seguridad antifraude y la integración del módulo de **Caja** con el Punto de Venta (POS), membresías y el **Catálogo Web Público**.

---

## 1. Visión General y Regla Fundamental

En la plataforma, la **Caja (Sesión de Caja)** es el eje central de control financiero de cada sede o empresa.

> ### ⚠️ Regla Fundamental del Sistema
> **Ninguna transacción monetaria puede registrarse sin una sesión de caja abierta.**
>
> Si la caja está cerrada:
> - El **Punto de Venta (POS)** no permite completar ventas de productos.
> - El módulo de **Suscripciones** impide registrar cobros de membresías o renovaciones.
> - El módulo de **Solicitudes del Catálogo Web** impide que el personal apruebe pedidos o vouchers de pago enviados por clientes.
> - Solo puede existir **una única sesión de caja abierta simultáneamente** por empresa.

---

## 2. Diagrama de Flujo del Ciclo de Caja

```mermaid
flowchart TD
    A([Inicio de Turno]) --> B{¿Hay caja abierta?}
    
    B -- No --> C[Apertura de Caja\nTurno + Monto Inicial]
    B -- Sí, abierta por otro operador --> D[Cierre Forzado Administrativo\nPIN Admin + Motivo]
    D --> C
    
    C --> E[Sesión Activa de Caja]
    
    %% Operaciones de Entrada
    E --> F[Ventas POS\nProductos / Suplementos / Bebidas]
    E --> G[Membresías\nInscripciones y Renovaciones]
    E --> H[Catálogo Web Público\nAprobación de pedidos / vouchers]
    E --> J2[Inyección de Sencillo\nINGRESO_EXTRA con PIN Admin]
    
    %% Operaciones de Salida
    E --> I[Egresos Menores\nGastos operativos del turno]
    E --> J[Retiro de Fondos\nRemesas / Depósitos con PIN Admin]
    E --> K[Extornos y Anulaciones\nDevolución de dinero]
    
    F & G & H --> L[Acumulación por Método de Pago\nEfectivo, Tarjeta, Yape/Plin, Transferencia]
    J2 --> L2[Entradas de Efectivo al Cajón]
    I & J --> M[Salidas de Efectivo]
    
    L & L2 & M --> N([Fin de Turno: Cierre Ciego])
    N --> O[Conteo Físico de Efectivo\n+ Fondo dejado para siguiente turno]
    O --> P{Evaluación de Diferencia}
    
    P -- Diferencia = 0 --> Q[Estado: CUADRADA\nVerde]
    P -- Diferencia < 0 --> R[Estado: FALTANTE\nRojo]
    P -- Diferencia > 0 --> S[Estado: SOBRANTE\nAmarillo]
    
    Q & R & S --> T[Historial Inmutable\nReportes en Excel y PDF]
```

---

## 3. Fases del Flujo de Trabajo

### Fase 1: Apertura de Caja y Control de Discrepancia
* **Ruta en la app:** `/caja`
* **Permiso requerido:** `caja:operar`
* **Datos requeridos:**
  1. **Turno:** Se sugiere automáticamente según la hora local (`Mañana` antes de las 12:00, `Tarde` antes de las 18:00, `Noche` después de las 18:00).
  2. **Monto inicial en efectivo (S/):** El sencillo o fondo base para dar vuelto.
  3. **Control Antifraude de Fondo de Apertura (Validación contra Cierre Anterior):**
     * Antes de crear la sesión, el sistema consulta el campo `fondoParaSiguiente` de la última sesión cerrada de la misma empresa.
     * Si `montoInicial !== fondoParaSiguiente`:
       * La interfaz alerta visualmente al cajero mostrando la diferencia exacta (`+S/ X` o `-S/ Y`).
       * Se exige **obligatoriamente** el ingreso de un motivo en el campo `Observaciones`.
       * Se exige **obligatoriamente la autorización con PIN de Administrador**.
       * El sistema sella de forma inmutable una nota de auditoría: `[DISCREPANCIA APERTURA: Esperado S/ X, Declarado S/ Y (+/- dif) | Admin: <usuario>]: <motivo>`.
  4. **Observaciones:** Notas sobre el estado inicial del cajón (obligatorias si hay discrepancia).

---

### Fase 2: Operaciones durante el Turno (Entradas y Salidas)

#### A. Ingresos por Punto de Venta (POS)
* **Ruta:** `/pos`
* Permite seleccionar productos físicos (bebidas, suplementos, ropa, etc.).
* Permite asignar la venta a un socio registrado o a público general.
* Admite pagos únicos o pagos mixtos divididos entre:
  * `EFECTIVO`
  * `TARJETA`
  * `TRANSFERENCIA`
  * `YAPE_PLIN`
* Emite el comprobante configurado (Boleta, Factura con SUNAT o Nota de Venta interna) y descuenta el stock del inventario.

#### B. Ingresos por Planes y Membresías
* **Ruta:** `/socios`, `/suscripciones`
* Cada cobro de plan genera internamente un registro de venta asociado al comprobante y a la sesión de caja abierta.

#### C. Inyección de Sencillo (`INGRESO_EXTRA`)
* Entrada de dinero en efectivo al cajón a mitad de turno (por ejemplo, cuando el cajero se queda sin monedas o billetes pequeños para dar vuelto y el administrador le entrega sencillo).
* **Seguridad:** Requiere obligatoriamente el **PIN de Administrador**.
* Suma directamente al efectivo físico esperado en el cajón sin requerir una venta.

#### D. Egresos de Caja (Gastos Menores y Control de Topes)
* Registra compras cotidianas de bajo valor necesarias para la operación (artículos de aseo, agua, reparaciones urgentes).
* Requiere una descripción clara y el monto en efectivo.
* **Control Antifraude de Topes:**
  * Si el monto individual supera **S/ 30.00** (`UMBRAL_EGRESO_SIN_PIN`), el sistema exige obligatoriamente autorización con **PIN de Administrador**.
  * Si el monto acumulado de egresos del turno supera **S/ 100.00** (`UMBRAL_ACUMULADO_EGRESOS_SIN_PIN`), cualquier egreso posterior exige obligatoriamente **PIN de Administrador**.
  * El usuario del administrador que autorizó queda registrado de forma auditable en `autorizadoPor`.
* Se descuenta directamente del saldo de efectivo esperado en caja.

#### E. Retiros de Fondos (Remesas)
* Salidas de dinero de mayor volumen destinadas a depósitos bancarios o entregas al propietario/administrador.
* **Seguridad:** Requiere obligatoriamente el **PIN de Administrador**.
* Si el monto solicitado supera el efectivo real disponible en caja, el sistema rechaza la transacción.

#### F. Extornos y Anulaciones de Venta (Seguridad Estricta)
* **Regla General:** Para prevenir cualquier modalidad de fraude en efectivo mediante anulaciones no autorizadas, **CUALQUIER anulación o extorno exige obligatoriamente el PIN de Administrador y un motivo detallado**, sin excepción, incluso si la venta se realizó en el turno actual.
* **Venta del mismo turno:** Se anula el comprobante, se repone el stock y se descuenta el ingreso de la caja actual. El usuario del administrador que autorizó se guarda en `log_anulaciones.anulado_por`.
* **Venta de un turno anterior (caja ya cerrada):**
  * Requiere el **PIN de Administrador**.
  * Si la venta involucró efectivo, el sistema genera automáticamente un movimiento de **EGRESO en la caja actual** bajo el concepto de devolución, asegurando que el dinero entregado hoy no genere descuadre en el cajón físico del turno actual.
  * Queda registrado quién autorizó en `log_anulaciones` y en el egreso generado.

---

### Fase 3: Integración con la Página Web Pública (Catálogo Online)

El sistema cuenta con un portal público para clientes (`/catalogo` o `/catalogo/[empresa]`):

1. **Pedido del cliente en la web:**
   * El cliente accede al catálogo desde su celular o navegador.
   * Selecciona planes de entrenamiento o productos del gimnasio.
   * En el checkout online, ingresa sus datos personales (DNI, nombres, teléfono), el número de operación bancaria y adjunta la foto del comprobante/voucher (Yape, Plin o Transferencia).
   * La solicitud se guarda con estado **`PENDIENTE`**.
   * Para productos físicos, el sistema **reserva el stock** temporalmente para evitar sobreventas.

2. **Validación por Recepción:**
   * El personal del gimnasio entra al panel administrativo en `/solicitudes`.
   * Visualiza los datos del cliente y abre el visor de comprobante para verificar la autenticidad del pago.

3. **Aprobación e Impacto en Caja:**
   * Al hacer clic en **"Aprobar Solicitud"**, el sistema ejecuta `registrarVenta` o `crearSuscripcion`.
   * **Validación de caja:** Si no hay una caja abierta en ese momento, el sistema rechaza la aprobación indicando que debe abrirse el turno de caja primero.
   * **Asociación financiera:** El cobro se asocia automáticamente a la sesión de caja activa bajo el método `YAPE_PLIN` o `TRANSFERENCIA`.
   * **Resultado:** La venta online queda rendida y auditada en el turno del operador que la aprobó, sumando a los ingresos digitales sin desfasar el conteo de efectivo físico.

4. **Rechazo de Pedido (`rechazarSolicitud`):**
   * El recepcionista puede rechazar un pedido pendiente indicando **obligatoriamente un motivo de rechazo**.
   * Pasa el estado a **`RECHAZADA`** y libera inmediatamente el stock reservado al inventario general dentro de una transacción atómica (`prisma.$transaction`).
   * **No requiere caja abierta** porque no involucra ingreso ni egreso de dinero.
   * Notifica automáticamente al cliente vía correo con el motivo del rechazo.

5. **Expiración Automática por TTL (24 Horas):**
   * Previene el secuestro indefinido de stock por pedidos no pagados.
   * El sistema busca solicitudes en estado `PENDIENTE` con más de 24 horas de antigüedad.
   * Las transiciona a estado **`EXPIRADA`** y libera el stock reservado de forma 100% atómica.
   * Se ejecuta mediante validación *lazy* al ingresar a `/solicitudes` y `/catalogo`, así como mediante la tarea programada en `/api/cron/solicitudes`.

---

### Fase 4: Cierre de Caja con "Arqueo Ciego" (Blind Close)

El sistema incorpora un mecanismo de seguridad antifraude de **Arqueo Ciego**:

1. **Efectivo Oculto:**
   * Durante todo el turno, el cajero **NO puede ver en pantalla cuánto dinero en efectivo debería tener**.
   * La interfaz muestra: `"🔒 Oculto hasta el cierre · Arqueo ciego"`.
   * Solo los usuarios con rol de Administrador pueden ver el total general en tiempo real.

2. **Declaración Física:**
   * Al pulsar **"Cerrar caja"**, el operador debe contar billete por billete y moneda por moneda el dinero físico que tiene en mano e ingresarlo en el campo `montoFinalReal`.
   * Además, debe ingresar cuánto efectivo dejará en el cajón para el turno siguiente (`fondoParaSiguiente`).

3. **Cálculo del Sistema:**
   $$\text{Monto Esperado} = \text{Monto Inicial} + \text{Ventas en Efectivo} + \text{Ingresos Extra} - (\text{Egresos} + \text{Retiros})$$
   $$\text{Diferencia} = \text{Monto Contado Físico} - \text{Monto Esperado}$$

4. **Calificación del Cierre:**
   * **CUADRADA:** Diferencia = 0.00 (el dinero físico coincide exactamente con el sistema).
   * **FALTANTE:** Diferencia < 0.00 (falta dinero físico en el cajón).
   * **SOBRANTE:** Diferencia > 0.00 (hay más dinero físico del registrado).

5. **Congelamiento de Datos:**
   * Los totales por cada método de pago, cantidad de ventas y egresos se guardan en un JSON inmutable (`resumenJson`) dentro del registro de la sesión para evitar alteraciones posteriores.

---

### Fase 5: Cierre Forzado Administrativo (Contingencia)

Si un cajero abandona su puesto o termina su turno y olvida cerrar la caja:
* El siguiente cajero no puede abrir su turno porque el sistema detecta una sesión previa activa.
* Se habilita el botón de advertencia **"Cierre forzado"**:
  1. Requiere ingresar el motivo por escrito (ej. *"Cajero del turno mañana se retiró sin cerrar"*).
  2. Requiere ingresar el **PIN de Administrador**.
  3. Requiere contar el dinero encontrado en el cajón e indicar el fondo para el nuevo turno.
  4. Queda asentada una nota de auditoría inmutable: `[CIERRE FORZADO - Admin: <usuario> | Operador: <cajero>]`.
  5. La caja queda liberada de inmediato para que el nuevo operador inicie su turno.

---

### Fase 6: Historial, Auditoría y Exportación

En la pestaña **Historial de cierres** (`/caja`):
* **Filtros por estado:** Todas, Cuadradas, Faltantes, Sobrantes.
* **Detalle interactivo:** Al hacer clic en cualquier fila del historial, se despliega un panel lateral con:
  * Resumen global de ingresos y egresos.
  * Desglose completo por método de pago (Efectivo, Tarjeta, Transferencia, Yape/Plin).
  * Lista detallada de todas las ventas con número de comprobante, cliente y monto.
  * Registro de movimientos de egreso y retiros autorizados.
  * Registro de extornos y anulaciones.
* **Exportación de reportes:**
  * **Excel (.xlsx):** Exporta la tabla de cierres con sus montos, diferencias y observaciones.
  * **PDF:** Genera el informe visual listo para impresión o archivo contable.

---

## 4. Medidas de Seguridad y Control de Fraude

1. **Protección contra fuerza bruta en PIN Admin:**
   * Si alguien intenta adivinar el PIN administrativo para autorizar retiros, egresos mayores o anulaciones, el sistema cuenta los fallos.
   * Al **5° intento fallido**, el sistema bloquea cualquier intento de autorización administrativa durante **2 minutos**.
2. **Autorización Obligatoria en Anulaciones:**
   * Todo extorno de comprobante (boleta, factura o nota) requiere obligatoriamente PIN de Administrador, cerrando la posibilidad de que un operador anule ventas para quedarse con el efectivo.
3. **Tope de Egresos Menores sin PIN:**
   * Límite por operación: S/ 30.00.
   * Límite acumulado por turno: S/ 100.00.
   * Superado cualquier límite, el modal y el backend bloquean el registro hasta que un administrador coloque su PIN.
4. **Aislamiento Multi-inquilino (Multi-tenant):**
   * Todas las consultas y mutaciones de caja filtran estrictamente por `empresaId`. Ninguna sucursal o empresa puede ver o alterar cajas ajenas.
   * Las sesiones y cierres están protegidos por transacciones atómicas en base de datos (`prisma.$transaction`).
5. **Log inmutable de auditoría:**
   * Cada anulación se almacena en la tabla `log_anulaciones` con el Administrador que autorizó (`anuladoPor`), motivo, fecha y monto devuelto en efectivo.

---

## 5. Estructura de Datos en Base de Datos (Prisma)

### Modelo: `SesionCaja` (`sesiones_caja`)
| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `Int` | Identificador autoincremental de la sesión |
| `empresaId` | `Int` | ID de la empresa/sede (Multi-tenant) |
| `cajaFisicaId` | `Int` | ID del punto de cobro/caja física (default: 1, escalabilidad multi-caja) |
| `turno` | `String` | Nombre del turno (Mañana, Tarde, Noche, etc.) |
| `username` | `String` | Usuario que aperturó la caja |
| `aperturaAt` | `DateTime` | Fecha y hora exacta de apertura |
| `cierreAt` | `DateTime?` | Fecha y hora exacta de cierre |
| `montoInicial` | `Decimal(10,2)` | Efectivo con el que arrancó el turno |
| `montoFinalEsperado` | `Decimal(10,2)?` | Efectivo que el sistema calculó que debía haber |
| `montoFinalReal` | `Decimal(10,2)?` | Efectivo físico contado por el cajero |
| `diferencia` | `Decimal(10,2)?` | `montoFinalReal - montoFinalEsperado` |
| `fondoParaSiguiente` | `Decimal(10,2)?` | Dinero que se deja en cajón para el siguiente turno |
| `estado` | `Enum` | `ABIERTA`, `CUADRADA`, `FALTANTE`, `SOBRANTE` |
| `observaciones` | `String?` | Notas del turno o registro de cierre forzado |
| `resumenJson` | `Json?` | Snapshot inmutable nativo de las métricas del turno |

> **Prevención de Race Conditions en Apertura Concurrente:**
> - Aislamiento transaccional: `prisma.$transaction(..., { isolationLevel: 'Serializable' })`
> - Restricción a nivel de motor PostgreSQL: `CREATE UNIQUE INDEX unica_caja_abierta_por_empresa_y_caja ON caja.sesiones_caja (empresa_id, caja_fisica_id) WHERE estado = 'ABIERTA';`

### Modelo: `MovimientoCaja` (`movimientos_caja`)
| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `Int` | Identificador del movimiento |
| `sesionId` | `Int` | Sesión de caja a la que pertenece |
| `tipo` | `Enum` | `EGRESO` (gasto), `RETIRO_FONDOS` (remesa) o `INGRESO_EXTRA` (inyección de sencillo) |
| `descripcion` | `String` | Motivo o concepto del movimiento |
| `monto` | `Decimal(10,2)` | Monto en soles |
| `username` | `String` | Usuario operador que registró el movimiento |
| `autorizadoPor` | `String?` | Nombre del Administrador que validó el PIN |
| `fecha` | `DateTime` | Momento del movimiento |

---

## 6. Matriz de Permisos

| Permiso | Nombre | Qué permite hacer |
| :--- | :--- | :--- |
| `caja:ver` | Ver caja | Ver el estado de la sesión actual y explorar el historial de cierres y reportes. |
| `caja:operar` | Operar caja | Abrir caja, cerrar caja, registrar egresos, solicitar retiros de fondos y extornar ventas del turno. |
| `ROL_ADMIN` | Administrador | Ver los saldos esperados en vivo (sin bloqueo ciego), autorizar retiros con PIN, forzar cierres de contingencia y autorizar extornos de turnos pasados. |

---

## 7. Validación Antifraude de Vouchers y N° de Operación

Para erradicar la reutilización de capturas o vouchers bancarios (fraude recurrente en cobros por **Yape**, **Plin** y **Transferencia** tanto en el POS presencial como en los pedidos web):

### 1. Normalización Estricta
- Todo número de operación se procesa con `normalizarNumeroOperacion`:
  $$\text{normalizado} = \text{op}.\text{replace}(/\backslash s+/g, "").\text{trim}().\text{toUpperCase}()$$
- Se eliminan espacios intermedios, sangrías y se estandariza a mayúsculas para evitar evasiones como `"12 34 56"` frente a `"123456"`.

### 2. Obligatoriedad Incondicional
- Si el método de pago seleccionado es `YAPE_PLIN` o `TRANSFERENCIA`:
  - **POS**: El cajero debe ingresar obligatoriamente el N° de Operación en el formulario de cobro antes de poder confirmar la venta.
  - **Catálogo Web**: El cliente debe ingresar obligatoriamente su N° de Operación en las solicitudes de productos o suscripciones online.
  - **Suscripciones**: Al cobrar cuotas o pagos iniciales por transferencia o billetera digital.

### 3. Ventana de Detección de Duplicados (30 Días por Empresa)
Antes de guardar la venta o aprobar la solicitud, la función `validarOperacionUnica` consulta de forma atómica dentro de la transacción:
1. **`Venta` / `PagoVenta`**: Si existe una venta activa (`activo: true`) en los últimos 30 días para la misma `empresaId` con dicho número de operación y método de pago.
2. **`SolicitudProducto`**: Si existe un pedido web en estado `PENDIENTE`, `APROBADA` o `ENTREGADO` en los últimos 30 días con dicho número.
3. **`SolicitudMembresia`**: Si existe una solicitud en estado `PENDIENTE` o `APROBADA` en los últimos 30 días con dicho número.

### 4. Mensajes de Error Descriptivos
Si se detecta un duplicado, el sistema bloquea inmediatamente la transacción y muestra el comprobante o solicitud previo con su fecha de registro:
- *Ejemplo en POS*: `El N° de operación "98765432" (Yape / Plin) ya fue registrado el 05 nov 2026, 04:30 p.m. en el comprobante Boleta B001-142. No se permite reutilizar vouchers de pago.`
- *Ejemplo en Web*: `El N° de operación "98765432" ya fue registrado el 05 nov 2026, 02:15 p.m. en la solicitud de productos SOL-12 (aprobada). No se permite reutilizar vouchers de pago.`

---

## 8. Extornos y Anulaciones con Facturación Electrónica SUNAT

Para mantener la consistencia legal y tributaria ante la SUNAT y evitar discrepancias entre el cajón de efectivo, el inventario físico y la declaración fiscal:

```mermaid
flowchart TD
    A["Solicitud de Anulación / Extorno"] --> B{"Tipo de Comprobante"}
    B -->|"NOTA_VENTA (Interno)"| C["Validar PIN Admin"]
    C --> D["Transacción BD: Reposición Stock + Egreso en Caja si aplica + LogAnulacion"]
    
    B -->|"BOLETA o FACTURA (Fiscal)"| E{"¿Declarada con Serie/Correlativo?"}
    E -->|No / Sin numerar| C
    E -->|Sí| F["Invocar Facturador SUNAT (anularComprobanteSunat)"]
    
    F --> G{"¿Respuesta Exitosa del Facturador?"}
    G -->|"No / Error / Rechazo"| H["ABORTAR: Venta permanece activa, NO se modifica caja ni inventario"]
    G -->|"Sí (ACEPTADO / EN_COLA)"| I["Guardar estado tributario (NOTA_CREDITO_EMITIDA / ANULADO_SUNAT) + XML/CDR"]
    I --> J["Transacción BD: Ejecutar Extorno en SesionCaja + Reponer Stock + LogAnulacion"]
```

### Reglas del Flujo Tributario:
1. **Comprobante Interno (`NOTA_VENTA`)**:
   - Procede directamente con la anulación local dentro de `prisma.$transaction`.
   - Se valida el PIN de Administrador de forma obligatoria.
   - Se repone el stock físico en inventario (`moverStock` tipo `ENTRADA`).
   - Si la venta pertenecía a una caja anterior cerrada y tuvo efectivo, se genera un `EGRESO` de devolución en la caja activa actual.
   - Se cancela la membresía asociada si la venta correspondió al cobro de un plan.
   - Se guarda el evento inmutable en `LogAnulacion`.

2. **Comprobante Fiscal Declarado (`BOLETA` o `FACTURA`)**:
   - **Prohibición de Anulación Simple**: Si el comprobante cuenta con serie y correlativo fiscal declarado ante SUNAT, el sistema **no permite** un simple cambio a `activo = false`.
   - **Invocación al Facturador Electrónico**:
     - Se genera una **Nota de Crédito Electrónica** (tipo de documento `07`, tipo de nota `01` *"Anulación de la operación"* con serie `FC01` para Facturas y `BC01` para Boletas) o Comunicación de Baja.
     - Se envía el documento afectado (`numDocAfectado: ${serie}-${correlativo}`) y motivo a la API de facturación.
   - **Condición Estricta de Éxito**:
     - **Si el facturador o SUNAT falla o rechaza**: Se detiene la operación lanzando una excepción descriptiva. La venta permanece válida y no se altera el dinero de caja ni el stock de inventario.
     - **Si el facturador confirma la recepción exitosa**:
       - Se actualiza `estadoSunat` a `NOTA_CREDITO_EMITIDA` (o `ANULADO_SUNAT`).
       - Se guardan los enlaces inmutables al XML firmado (`enlaceXmlFirmado`), XML sin firmar (`enlaceXmlSinFirmar`), PDF y la constancia de recepción CDR (`enlaceCdr`).
       - Se ejecuta en la base de datos el extorno financiero en `SesionCaja`, la reposición de inventario y el registro de auditoría en `LogAnulacion`.

---

## 9. Restricciones y Validación de Entradas (Solo Números y Solo Letras)

Para garantizar la integridad de los datos en toda la aplicación y prevenir errores de digitación o inyecciones:

### 1. Campos Numéricos Estrictos (`filterMode="numeric"`)
- **DNI**: Restringido a exactamente 8 dígitos (`^\d{8}$`).
- **RUC**: Restringido a 11 dígitos iniciando en 10 o 20 (`^(10|20)\d{9}$`).
- **Teléfono / Celular**: Restringido a 9 dígitos numéricos (`^\d{9}$`).
- **PIN de Administrador**: Restringido a 4-6 dígitos (`^\d{4,6}$`).
- **N° de Operación / Voucher**: Restringido a dígitos sin espacios ni letras (`^\d{6,15}$`).
- **Comportamiento UI**: Se rechazan y descartan automáticamente letras, espacios y caracteres especiales tanto al teclear como al pegar texto.

### 2. Campos Decimales Monetarios (`filterMode="decimal"`)
- **Montos en Caja y POS**: Admite únicamente dígitos y como máximo un único separador decimal (punto).
- Normaliza comas a puntos y previene formatos inválidos como `12.34.56`.

### 3. Campos Alfabéticos Estrictos (`filterMode="letters"`)
- **Nombre Completo / Nombre de Cliente**: Solo admite letras del alfabeto (incluyendo vocales con tildes `á, é, í, ó, ú, Á, É, Í, Ó, Ú`, la diéresis `ü, Ü`, y la letra `ñ, Ñ`) y espacios.
- **Validación Backend (Zod)**: Esquema `regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/)` que rechaza cualquier nombre que contenga números o símbolos extraños.


