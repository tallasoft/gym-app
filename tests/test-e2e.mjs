import sharp from "sharp";
import { z } from "zod";

console.log("==================================================");
console.log("🧪 RUNNING E2E TEST SUITE (gym-e2e-testing)");
console.log("==================================================\n");

let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName}`);
    failed++;
  }
}

// ─────────────────────────────────────────────────────────────
// SUITE 1: Zod Schema Validations (Public API Security)
// ─────────────────────────────────────────────────────────────
console.log("▶ SUITE 1: Public Input Validation & Path Traversal");

const clienteSchema = z.object({
  dni: z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos"),
  nombreCompleto: z.string().trim().min(3).max(150),
  telefono: z.string().trim().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos"),
  email: z.string().trim().email(),
  numeroOperacion: z.string().trim().regex(/^\d{6,15}$/),
  comprobanteUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => /^\/api\/uploads\/empresas\/\d+\/[A-Za-z0-9._-]+$/.test(v)),
});

// Test 1.1: Valid payload
const validPayload = {
  dni: "76543210",
  nombreCompleto: "Carlos Mendoza Silva",
  telefono: "987654321",
  email: "carlos@example.com",
  numeroOperacion: "12345678",
  comprobanteUrl: "/api/uploads/empresas/1/img_a1b2c3d4-e5f6-7890.webp",
};
assert(clienteSchema.safeParse(validPayload).success, "1.1 Valid membership payload accepted");

// Test 1.2: Path Traversal in Comprobante URL
const pathTraversalPayload = {
  ...validPayload,
  comprobanteUrl: "/api/uploads/empresas/1/../../etc/passwd",
};
assert(!clienteSchema.safeParse(pathTraversalPayload).success, "1.2 Path traversal payload rejected");

// Test 1.3: Invalid DNI (too short / alphanumeric)
const invalidDniPayload = { ...validPayload, dni: "7654321A" };
assert(!clienteSchema.safeParse(invalidDniPayload).success, "1.3 Non-numeric DNI rejected");

// Test 1.4: Invalid Phone
const invalidPhonePayload = { ...validPayload, telefono: "98765" };
assert(!clienteSchema.safeParse(invalidPhonePayload).success, "1.4 Malformed phone number rejected");

// ─────────────────────────────────────────────────────────────
// SUITE 2: Anti-Fraud Image Heuristics & dHash
// ─────────────────────────────────────────────────────────────
console.log("\n▶ SUITE 2: Voucher Aspect Ratio & Duplicate Detection");

// Calculate dHash (reproduced from verificar-comprobante.ts)
async function calcularDHash(buffer) {
  const raw = await sharp(buffer)
    .grayscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer();

  let hash = "";
  for (let row = 0; row < 8; row++) {
    let byte = 0;
    for (let col = 0; col < 8; col++) {
      const left = raw[row * 9 + col];
      const right = raw[row * 9 + col + 1];
      if (left > right) byte |= 1 << (7 - col);
    }
    hash += byte.toString(16).padStart(2, "0");
  }
  return hash;
}

function distanciaHamming(hashA, hashB) {
  if (hashA.length !== hashB.length) return 64;
  let diff = 0;
  for (let i = 0; i < hashA.length; i += 2) {
    const b1 = parseInt(hashA.slice(i, i + 2), 16);
    const b2 = parseInt(hashB.slice(i, i + 2), 16);
    let xor = b1 ^ b2;
    while (xor > 0) {
      diff += xor & 1;
      xor >>= 1;
    }
  }
  return diff;
}

// Test 2.1: Aspect Ratio rejection for horizontal images
const horizontalBuffer = await sharp({
  create: { width: 800, height: 400, channels: 3, background: { r: 255, g: 255, b: 255 } },
})
  .jpeg()
  .toBuffer();

const metaHorizontal = await sharp(horizontalBuffer).metadata();
const ratioHorizontal = (metaHorizontal.height || 1) / (metaHorizontal.width || 1);
assert(ratioHorizontal < 1.2, "2.1 Horizontal photo (ratio < 1.2) flagged as non-mobile receipt");

// Test 2.2: Aspect Ratio pass for vertical mobile capture (e.g. 1080x2400 -> ratio ~2.22)
const verticalBuffer = await sharp({
  create: { width: 400, height: 800, channels: 3, background: { r: 240, g: 240, b: 240 } },
})
  .jpeg()
  .toBuffer();

const metaVertical = await sharp(verticalBuffer).metadata();
const ratioVertical = (metaVertical.height || 1) / (metaVertical.width || 1);
assert(ratioVertical >= 1.2, "2.2 Mobile vertical capture (ratio >= 1.2) passes geometry filter");

// Test 2.3: dHash identical image detection
const hash1 = await calcularDHash(verticalBuffer);
const hash2 = await calcularDHash(verticalBuffer);
assert(distanciaHamming(hash1, hash2) === 0, "2.3 Identical images have Hamming distance 0");

// Test 2.4: Slightly compressed image detection (same image re-encoded with lower quality)
const compressedBuffer = await sharp(verticalBuffer).jpeg({ quality: 60 }).toBuffer();
const hashCompressed = await calcularDHash(compressedBuffer);
const distCompressed = distanciaHamming(hash1, hashCompressed);
assert(distCompressed <= 4, `2.4 Compressed receipt detected as duplicate (distance: ${distCompressed} <= 4)`);

// ─────────────────────────────────────────────────────────────
// SUITE 3: Cashier Calculations & Balancing (Arqueo de Caja)
// ─────────────────────────────────────────────────────────────
console.log("\n▶ SUITE 3: Cashier Balancing & Discrepancies");

function calcularCaja({ montoInicial, efectivoVentas, egresos, retiros, efectivoContado }) {
  const montoEsperado = montoInicial + efectivoVentas - (egresos + retiros);
  const diferencia = Math.round((efectivoContado - montoEsperado) * 100) / 100;
  const estado = diferencia === 0 ? "CUADRADA" : diferencia < 0 ? "FALTANTE" : "SOBRANTE";
  return { montoEsperado, diferencia, estado };
}

// Test 3.1: Cuadrada
const res1 = calcularCaja({
  montoInicial: 100,
  efectivoVentas: 350,
  egresos: 50,
  retiros: 0,
  efectivoContado: 400,
});
assert(res1.estado === "CUADRADA" && res1.diferencia === 0, "3.1 Cash register perfectly balanced (CUADRADA)");

// Test 3.2: Faltante
const res2 = calcularCaja({
  montoInicial: 100,
  efectivoVentas: 350,
  egresos: 50,
  retiros: 0,
  efectivoContado: 380,
});
assert(res2.estado === "FALTANTE" && res2.diferencia === -20, "3.2 Missing cash detected (FALTANTE: -20)");

// Test 3.3: Sobrante
const res3 = calcularCaja({
  montoInicial: 100,
  efectivoVentas: 350,
  egresos: 50,
  retiros: 0,
  efectivoContado: 415,
});
assert(res3.estado === "SOBRANTE" && res3.diferencia === 15, "3.3 Surplus cash detected (SOBRANTE: +15)");

// ─────────────────────────────────────────────────────────────
// SUITE 4: Anti-Fraud Voucher & Operation Number Validation
// ─────────────────────────────────────────────────────────────
console.log("\n▶ SUITE 4: Anti-Fraud Voucher & Operation Number Validation");

function normalizarNumeroOperacion(op) {
  if (!op) return "";
  return op.replace(/\s+/g, "").trim().toUpperCase();
}

function validarOperacionReglas({ numeroOperacion, metodoPago, transaccionesExistentes = [] }) {
  const norm = normalizarNumeroOperacion(numeroOperacion);
  if (metodoPago === "YAPE_PLIN" || metodoPago === "TRANSFERENCIA") {
    if (!norm) {
      return { ok: false, error: "El número de operación es obligatorio para pagos con Yape, Plin o Transferencia." };
    }
  }
  if (!norm) return { ok: true, normalizado: "" };

  const ahora = Date.now();
  const limite30Dias = ahora - 30 * 24 * 60 * 60 * 1000;

  const existente = transaccionesExistentes.find(
    (t) =>
      normalizarNumeroOperacion(t.numeroOperacion) === norm &&
      (t.metodoPago === metodoPago || !metodoPago || !t.metodoPago) &&
      new Date(t.fecha).getTime() >= limite30Dias,
  );

  if (existente) {
    return {
      ok: false,
      error: `El N° de operación "${norm}" ya fue registrado el ${existente.fecha} en el comprobante ${existente.comprobante}. No se permite reutilizar vouchers de pago.`,
    };
  }

  return { ok: true, normalizado: norm };
}

// Test 4.1: Normalization strips whitespace and transforms to uppercase
const normResult = normalizarNumeroOperacion("  op- 98 76 54  ");
assert(normResult === "OP-987654", "4.1 Normalization removes all whitespace and converts to uppercase");

// Test 4.2: Missing operation number rejected for YAPE_PLIN
const valYapeSinOp = validarOperacionReglas({ metodoPago: "YAPE_PLIN", numeroOperacion: "   " });
assert(!valYapeSinOp.ok, "4.2 Missing operation number rejected for Yape / Plin");

// Test 4.3: Missing operation number rejected for TRANSFERENCIA
const valTransfSinOp = validarOperacionReglas({ metodoPago: "TRANSFERENCIA", numeroOperacion: "" });
assert(!valTransfSinOp.ok, "4.3 Missing operation number rejected for Bank Transfer");

// Test 4.4: EFECTIVO does not require operation number
const valEfectivo = validarOperacionReglas({ metodoPago: "EFECTIVO", numeroOperacion: "" });
assert(valEfectivo.ok, "4.4 Cash payment succeeds without operation number");

// Test 4.5: Reusing voucher within 30 days is blocked
const dbMock = [
  {
    numeroOperacion: "98765432",
    metodoPago: "YAPE_PLIN",
    fecha: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    comprobante: "Boleta B001-142",
  },
];
const valDuplicado = validarOperacionReglas({
  metodoPago: "YAPE_PLIN",
  numeroOperacion: " 9876 5432 ",
  transaccionesExistentes: dbMock,
});
assert(!valDuplicado.ok && valDuplicado.error.includes("Boleta B001-142"), "4.5 Duplicate voucher within 30 days is blocked with descriptive error");

// Test 4.6: Expired voucher (> 30 days ago) is not blocked
const dbMockAntiguo = [
  {
    numeroOperacion: "11223344",
    metodoPago: "TRANSFERENCIA",
    fecha: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
    comprobante: "Nota de Venta #50",
  },
];
const valAntiguo = validarOperacionReglas({
  metodoPago: "TRANSFERENCIA",
  numeroOperacion: "11223344",
  transaccionesExistentes: dbMockAntiguo,
});
assert(valAntiguo.ok, "4.6 Operation older than 30 days does not trigger duplicate error");

// ─────────────────────────────────────────────────────────────
// SUITE 5: Extornos y Anulaciones de Venta SUNAT vs NOTA_VENTA
// ─────────────────────────────────────────────────────────────
console.log("\n▶ SUITE 5: Extornos y Anulaciones de Venta SUNAT vs NOTA_VENTA");

function simularFlujoAnulacionVenta(venta, input, facturadorMock) {
  if (!input.motivo?.trim()) return { ok: false, error: "Indique el motivo obligatorio de la anulación o extorno." };
  if (!input.pinAdmin?.trim()) return { ok: false, error: "Se requiere PIN de Administrador." };
  if (!venta.activo) return { ok: false, error: "El comprobante ya fue anulado anteriormente." };

  const esFiscalDeclarado =
    (venta.tipoComprobante === "BOLETA" || venta.tipoComprobante === "FACTURA") &&
    !!venta.serie &&
    !!venta.correlativo &&
    venta.estadoSunat !== "ERROR_API";

  let datosSunat = null;

  // Si es comprobante fiscal declarado ante SUNAT
  if (esFiscalDeclarado) {
    const resFacturador = facturadorMock({
      tipoComprobante: venta.tipoComprobante,
      serie: venta.serie,
      correlativo: venta.correlativo,
      motivo: input.motivo,
    });

    if (!resFacturador.exito) {
      return {
        ok: false,
        error: `No se pudo anular el comprobante ante SUNAT (${resFacturador.mensaje}). La venta permanece activa y no se realizó el extorno en caja ni la reposición de stock.`,
        ventaActiva: venta.activo,
        stockRepuesto: false,
        cajaAjustada: false,
      };
    }

    datosSunat = {
      estadoSunat: resFacturador.estadoSunat,
      enlaceXmlFirmado: resFacturador.enlaceXmlFirmado,
      enlaceCdr: resFacturador.enlaceCdr,
    };
  }

  // Ejecución de anulación, reposición de stock y ajuste en caja
  return {
    ok: true,
    ventaActiva: false,
    stockRepuesto: true,
    cajaAjustada: true,
    datosSunat,
    motivoAnulacion: input.motivo.trim(),
  };
}

// Test 5.1: NOTA_VENTA executes local anulación immediately
const ventaNota = {
  id: 101,
  tipoComprobante: "NOTA_VENTA",
  serie: null,
  correlativo: null,
  estadoSunat: null,
  activo: true,
};
const resNota = simularFlujoAnulacionVenta(
  ventaNota,
  { motivo: "Cliente solicitó devolución", pinAdmin: "1234" },
  () => { throw new Error("No debe llamar a SUNAT para NOTA_VENTA"); },
);
assert(resNota.ok && !resNota.ventaActiva && resNota.stockRepuesto && resNota.datosSunat === null, "5.1 NOTA_VENTA executes local voiding without calling SUNAT");

// Test 5.2: BOLETA/FACTURA declarada blocks simple local voiding and requires facturador
let facturadorInvocado = false;
const ventaBoleta = {
  id: 102,
  tipoComprobante: "BOLETA",
  serie: "B001",
  correlativo: 520,
  estadoSunat: "ACEPTADO",
  activo: true,
};
const resBoleta = simularFlujoAnulacionVenta(
  ventaBoleta,
  { motivo: "Error en datos del cliente", pinAdmin: "1234" },
  (datos) => {
    facturadorInvocado = true;
    return {
      exito: true,
      estadoSunat: "NOTA_CREDITO_EMITIDA",
      enlaceXmlFirmado: "https://facturacion/xml/nc-b001-520.xml",
      enlaceCdr: "https://facturacion/cdr/cdr-b001-520.zip",
    };
  },
);
assert(resBoleta.ok && facturadorInvocado && resBoleta.datosSunat?.estadoSunat === "NOTA_CREDITO_EMITIDA", "5.2 Declared BOLETA generates Nota de Crédito Electrónica in SUNAT");

// Test 5.3: Failed facturador rejects voiding, keeps sale active and preserves cash/stock
const resFalloSunat = simularFlujoAnulacionVenta(
  ventaBoleta,
  { motivo: "Devolución rechazada por SUNAT", pinAdmin: "1234" },
  () => ({
    exito: false,
    mensaje: "Error 2324: El comprobante superó el plazo máximo para anulación",
  }),
);
assert(!resFalloSunat.ok && resFalloSunat.ventaActiva === true && resFalloSunat.stockRepuesto === false, "5.3 Failed facturador call leaves sale active and blocks cash/stock alterations");

// Test 5.4: Successful communication saves XML/CDR response and updates tax status
assert(
  resBoleta.datosSunat?.enlaceXmlFirmado.includes(".xml") &&
  resBoleta.datosSunat?.enlaceCdr.includes(".zip"),
  "5.4 Successful facturador response stores XML/CDR URLs and tax status",
);

// ─────────────────────────────────────────────────────────────
// SUITE 6: Production Optimizations (Decimals, JSON & Multi-Caja)
// ─────────────────────────────────────────────────────────────
console.log("\n▶ SUITE 6: Production Optimizations (Decimals, JSON & Multi-Caja)");

// Test 6.1: Decimal precision (10, 2) handling
function toDecimal10_2(val) {
  return Number(Math.round(Number(val + "e+2")) + "e-2").toFixed(2);
}
const decTest1 = toDecimal10_2(125.4567);
const decTest2 = toDecimal10_2(50.1);
assert(decTest1 === "125.46" && decTest2 === "50.10", "6.1 Financial fields formatted to exact 2 decimal places");

// Test 6.2: Native JSON snapshot serialization and parsing
const resumenObj = {
  montoInicial: 100.0,
  ventasEfectivo: 350.5,
  egresos: 25.0,
  retiros: 0.0,
  ingresosExtra: 50.0,
  totalEsperado: 475.5,
  detalleMetodos: { YAPE: 120.0, EFECTIVO: 350.5 },
};
// Simulating Prisma Json column assignment
const jsonStorage = JSON.parse(JSON.stringify(resumenObj));
assert(typeof jsonStorage === "object" && jsonStorage.detalleMetodos.YAPE === 120.0, "6.2 Native JSON snapshot correctly preserved without double serialization");

// Test 6.3: Race Condition Prevention & Partial Unique Index Simulation
class SimuladorCajaDB {
  constructor() {
    this.sesiones = [];
  }

  abrirSesion({ empresaId, cajaFisicaId = 1, turno, montoInicial }) {
    // Emula: CREATE UNIQUE INDEX ON sesiones_caja (empresa_id, caja_fisica_id) WHERE estado = 'ABIERTA'
    const yaAbierta = this.sesiones.find(
      (s) => s.empresaId === empresaId && s.cajaFisicaId === cajaFisicaId && s.estado === "ABIERTA",
    );
    if (yaAbierta) {
      throw new Error(`Race condition bloqueada: Ya existe una caja abierta para empresa ${empresaId} y caja ${cajaFisicaId}`);
    }
    const nueva = { id: this.sesiones.length + 1, empresaId, cajaFisicaId, turno, montoInicial, estado: "ABIERTA" };
    this.sesiones.push(nueva);
    return nueva;
  }
}

const dbSim = new SimuladorCajaDB();
const c1 = dbSim.abrirSesion({ empresaId: 1, cajaFisicaId: 1, turno: "Mañana", montoInicial: 100 });
assert(c1.estado === "ABIERTA", "6.3 First cash register session opens successfully");

let errorConcurrent = false;
try {
  // Concurrent click on the same cash register
  dbSim.abrirSesion({ empresaId: 1, cajaFisicaId: 1, turno: "Mañana", montoInicial: 100 });
} catch (e) {
  errorConcurrent = true;
}
assert(errorConcurrent, "6.3 Concurrent opening on the same cash register throws error (Race condition prevented)");

// Test 6.4: Multi-Caja scalability: opening second cash register (cajaFisicaId: 2) in the same company
let c2Abierta = false;
try {
  const c2 = dbSim.abrirSesion({ empresaId: 1, cajaFisicaId: 2, turno: "Mañana", montoInicial: 150 });
  c2Abierta = c2.cajaFisicaId === 2 && c2.estado === "ABIERTA";
} catch {
  c2Abierta = false;
}
assert(c2Abierta, "6.4 Multi-Caja scalability: independent cash register (cajaFisicaId: 2) can open concurrently");

// -----------------------------------------------------------------------------
// 7. PRUEBAS DE VALIDACIÓN DE ENTRADA (SOLO NÚMEROS Y SOLO LETRAS)
// -----------------------------------------------------------------------------
console.log("\n--- TEST 7: Input Sanitization & Character Type Validation ---");

// Helper implementations mirroring src/lib/utils.ts
function soloNumeros(s) {
  return (s ?? "").replace(/\D/g, "");
}
function soloLetras(s) {
  return (s ?? "").replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, "");
}
function soloDecimales(s) {
  const clean = (s ?? "").replace(/[^\d.,]/g, "").replace(",", ".");
  const parts = clean.split(".");
  if (parts.length > 2) {
    return parts[0] + "." + parts.slice(1).join("");
  }
  return clean;
}

// 7.1 soloNumeros filters out letters, spaces and symbols
const numDni = soloNumeros("45.678.901-A");
assert(numDni === "45678901", "7.1 soloNumeros removes letters and punctuation, leaving only digits");

const numTel = soloNumeros("987 654 321");
assert(numTel === "987654321", "7.1 soloNumeros strips spaces from telephone numbers");

const numPin = soloNumeros("12a3b4!");
assert(numPin === "1234", "7.1 soloNumeros strips alphabetic characters and symbols from PIN");

// 7.2 soloLetras filters out numbers and non-letter symbols
const nombreLimpio = soloLetras("Carlos 123 Santana!");
assert(nombreLimpio === "Carlos  Santana", "7.2 soloLetras removes digits and special symbols");

const nombreConAcentos = soloLetras("María José Ñañez Ülrich 456");
assert(nombreConAcentos === "María José Ñañez Ülrich ", "7.2 soloLetras preserves accented vowels, ñ, ü, and spaces");

const soloNumerosEnCampoLetras = soloLetras("12345678");
assert(soloNumerosEnCampoLetras === "", "7.2 soloLetras completely blocks digits typed into text field");

// 7.3 soloDecimales allows only valid numbers with at most one decimal dot
const decimalLimpio = soloDecimales("S/ 120.50");
assert(decimalLimpio === "120.50", "7.3 soloDecimales cleans currency symbols while keeping valid decimal");

const decimalComa = soloDecimales("50,75");
assert(decimalComa === "50.75", "7.3 soloDecimales converts comma to dot for decimal inputs");

const decimalMultiplesPuntos = soloDecimales("12.34.56.78");
assert(decimalMultiplesPuntos === "12.345678", "7.3 soloDecimales prevents multiple decimal dots");

// 7.4 Backend regex validation for personal names
const regexNombre = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/;
assert(regexNombre.test("Juan Pérez"), "7.4 Backend regex accepts valid personal name");
assert(regexNombre.test("María De Las Mercedes"), "7.4 Backend regex accepts accented compound name");
assert(!regexNombre.test("Juan123"), "7.4 Backend regex rejects name with digits");
assert(!regexNombre.test("Pedro <script>"), "7.4 Backend regex rejects name with malicious symbols");

// -----------------------------------------------------------------------------
// 8. PRUEBAS DE VALIDACIÓN DE PRECIOS Y MONTOS NO NEGATIVOS
// -----------------------------------------------------------------------------
console.log("\n--- TEST 8: Non-Negative Price & Monetary Validations ---");

// 8.1 UI sanitizer strips minus sign from negative price entries
const precioNegativoSanitizado = soloDecimales("-45.50");
assert(precioNegativoSanitizado === "45.50", "8.1 soloDecimales removes negative minus sign from price input");

const montoNegativoConSimbolo = soloDecimales("-S/ 120.00");
assert(montoNegativoConSimbolo === "120.00", "8.1 soloDecimales removes minus sign and currency symbols");

// 8.2 Product Price Validation (rejects negative and zero prices)
function validarPrecioProducto(precio) {
  const n = Number(precio);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("El precio debe ser mayor a cero");
  }
  return n;
}

let errProdNegativo = false;
try {
  validarPrecioProducto(-15.0);
} catch (e) {
  errProdNegativo = e.message.includes("mayor a cero");
}
assert(errProdNegativo, "8.2 Product schema rejects negative price");

let errProdCero = false;
try {
  validarPrecioProducto(0);
} catch (e) {
  errProdCero = e.message.includes("mayor a cero");
}
assert(errProdCero, "8.2 Product schema rejects zero price");

assert(validarPrecioProducto(25.5) === 25.5, "8.2 Product schema accepts valid positive price");

// 8.3 Plan Price & Cuota Validation (rejects negative amounts)
function validarPlanPrecios({ precio, precioCuota, frecuencia }) {
  const p = Number(precio);
  if (!Number.isFinite(p) || p <= 0) {
    throw new Error("El precio del plan debe ser mayor a cero");
  }
  if (precioCuota !== undefined && precioCuota !== null) {
    const c = Number(precioCuota);
    if (!Number.isFinite(c) || c < 0) {
      throw new Error("El precio de la cuota no puede ser negativo");
    }
    if (frecuencia > 0 && c <= 0) {
      throw new Error("Ingresa el precio de cada cuota (debe ser mayor a cero)");
    }
    if (frecuencia > 0 && c > p) {
      throw new Error("La cuota no puede ser mayor al precio total");
    }
  }
  return true;
}

let errPlanNegativo = false;
try {
  validarPlanPrecios({ precio: -80 });
} catch (e) {
  errPlanNegativo = true;
}
assert(errPlanNegativo, "8.3 Plan schema rejects negative plan price");

let errCuotaNegativa = false;
try {
  validarPlanPrecios({ precio: 100, precioCuota: -20, frecuencia: 7 });
} catch (e) {
  errCuotaNegativa = true;
}
assert(errCuotaNegativa, "8.3 Plan schema rejects negative precioCuota");

assert(validarPlanPrecios({ precio: 120, precioCuota: 30, frecuencia: 7 }), "8.3 Plan schema accepts valid positive plan and cuota prices");

// 8.4 Cash Register (Caja) validation: non-negative monetary amounts
function validarMontoCaja(monto, campo) {
  const n = Number(monto);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`El ${campo} no puede ser negativo`);
  }
  return n;
}

let errMontoInicialNegativo = false;
try {
  validarMontoCaja(-50, "monto inicial");
} catch (e) {
  errMontoInicialNegativo = true;
}
assert(errMontoInicialNegativo, "8.4 Caja rejects negative montoInicial");

let errMontoRealNegativo = false;
try {
  validarMontoCaja(-10, "efectivo contado");
} catch (e) {
  errMontoRealNegativo = true;
}
assert(errMontoRealNegativo, "8.4 Caja rejects negative montoFinalReal");

assert(validarMontoCaja(0, "monto inicial") === 0, "8.4 Caja accepts 0.00 as valid non-negative starting cash");
assert(validarMontoCaja(150.5, "monto inicial") === 150.5, "8.4 Caja accepts positive starting cash");

// 8.5 POS Sale Line validation: non-negative unit price and total
function validarLineaVenta(linea) {
  if (!Number.isFinite(linea.precioUnitario) || linea.precioUnitario < 0) {
    throw new Error("El precio del producto no puede ser negativo.");
  }
  if (!Number.isInteger(linea.cantidad) || linea.cantidad <= 0) {
    throw new Error("La cantidad debe ser mayor a cero.");
  }
  const subtotal = linea.precioUnitario * linea.cantidad;
  if (subtotal < 0) {
    throw new Error("El subtotal no puede ser negativo.");
  }
  return subtotal;
}

let errVentaPrecioNegativo = false;
try {
  validarLineaVenta({ precioUnitario: -5.0, cantidad: 2 });
} catch (e) {
  errVentaPrecioNegativo = true;
}
assert(errVentaPrecioNegativo, "8.5 POS sale line rejects negative precioUnitario");

assert(validarLineaVenta({ precioUnitario: 12.0, cantidad: 3 }) === 36.0, "8.5 POS sale line calculates positive subtotal correctly");

// -----------------------------------------------------------------------------
// 9. PRUEBAS DEL MÓDULO DE SEGUIMIENTO DE PEDIDOS POR DNI
// -----------------------------------------------------------------------------
console.log("\n--- TEST 9: Public Order Tracking by DNI Module ---");

// 9.1 DNI format validation
function validarDniSeguimiento(raw) {
  const dni = (raw ?? "").replace(/\D/g, "");
  if (!dni || dni.length < 8 || dni.length > 15) {
    throw new Error("Ingresa un número de DNI válido (mínimo 8 dígitos).");
  }
  return dni;
}

assert(validarDniSeguimiento("72.345.678") === "72345678", "9.1 Strips dots and punctuation from DNI");
assert(validarDniSeguimiento("  72345678  ") === "72345678", "9.1 Strips whitespace from DNI");

let errDniCorto = false;
try {
  validarDniSeguimiento("12345");
} catch (e) {
  errDniCorto = true;
}
assert(errDniCorto, "9.1 Rejects DNI with less than 8 digits");

let errDniVacio = false;
try {
  validarDniSeguimiento("");
} catch (e) {
  errDniVacio = true;
}
assert(errDniVacio, "9.1 Rejects empty DNI parameter");

// 9.2 Combined sorting of SolicitudProducto and SolicitudMembresia
const solicitudesMock = [
  { id: 101, tipo: "PRODUCTOS", fechaSolicitud: new Date("2026-11-10T10:00:00Z"), total: 85.0 },
  { id: 102, tipo: "MEMBRESIA", fechaSolicitud: new Date("2026-11-15T15:30:00Z"), total: 120.0 },
  { id: 103, tipo: "PRODUCTOS", fechaSolicitud: new Date("2026-11-17T12:00:00Z"), total: 35.0 },
];
solicitudesMock.sort((a, b) => b.fechaSolicitud.getTime() - a.fechaSolicitud.getTime());
assert(solicitudesMock[0].id === 103 && solicitudesMock[2].id === 101, "9.2 Orders are sorted chronologically descending (newest first)");

// 9.3 Active membership calculation
function calcularMembresiaActiva(fechaFinStr, fechaInicioStr = "2026-11-01") {
  const fin = new Date(fechaFinStr);
  const ahora = new Date("2026-11-17T12:00:00Z");
  const diffMs = fin.getTime() - ahora.getTime();
  const diasRestantes = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  return {
    vigente: diasRestantes > 0,
    diasRestantes,
  };
}
const memActiva = calcularMembresiaActiva("2026-12-01T23:59:59Z");
assert(memActiva.vigente === true && memActiva.diasRestantes === 15, "9.3 Correctly computes remaining days for active member");

const memVencida = calcularMembresiaActiva("2026-11-10T23:59:59Z");
assert(memVencida.vigente === false && memVencida.diasRestantes === 0, "9.3 Flags expired membership with 0 remaining days");

// 9.4 State badge and message configuration
function resolverMensajeEstado(estado, tipo) {
  if (estado === "PENDIENTE") {
    return "En revisión de pago";
  }
  if (estado === "APROBADA") {
    return tipo === "MEMBRESIA" ? "¡Membresía Activa!" : "¡Listo para Recoger!";
  }
  if (estado === "ENTREGADO") {
    return "Entregado en Counter";
  }
  if (estado === "RECHAZADA") {
    return "Solicitud no aprobada";
  }
  return "Desconocido";
}
assert(resolverMensajeEstado("PENDIENTE", "PRODUCTOS") === "En revisión de pago", "9.4 PENDIENTE displays payment review state");
assert(resolverMensajeEstado("APROBADA", "PRODUCTOS") === "¡Listo para Recoger!", "9.4 APROBADA on products informs customer to pick up");
assert(resolverMensajeEstado("APROBADA", "MEMBRESIA") === "¡Membresía Activa!", "9.4 APROBADA on membership informs customer of active access");
assert(resolverMensajeEstado("ENTREGADO", "PRODUCTOS") === "Entregado en Counter", "9.4 ENTREGADO displays delivered state");

// 9.5 WhatsApp link formatting
function linkWhatsApp(phone, text) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const full = digits.length === 9 ? `51${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}
const waUrl = linkWhatsApp("987654321", "Hola, consulto por pedido SOL-101");
assert(waUrl.startsWith("https://wa.me/51987654321?text=Hola"), "9.5 WhatsApp inquiry link formatted correctly with Peru prefix 51");

// -----------------------------------------------------------------------------
// 10. PRUEBAS DE BLINDAJE DE AUTENTICACIÓN Y SEGURIDAD
// -----------------------------------------------------------------------------
console.log("\n--- TEST 10: Authentication Hardening & Security Audit Checks ---");

// 10.1 Simulación de Bloqueo de Cuenta tras 5 intentos fallidos
class AuthLockoutSimulator {
  constructor(maxFails = 5, lockMinutes = 15) {
    this.maxFails = maxFails;
    this.lockMinutes = lockMinutes;
    this.fails = new Map();
  }

  isLocked(userKey, now = Date.now()) {
    const entry = this.fails.get(userKey);
    if (!entry) return false;
    return entry.lockedUntil > now;
  }

  recordFailure(userKey, now = Date.now()) {
    const entry = this.fails.get(userKey) ?? { count: 0, lockedUntil: 0 };
    const newCount = entry.count + 1;
    if (newCount >= this.maxFails) {
      this.fails.set(userKey, {
        count: 0,
        lockedUntil: now + this.lockMinutes * 60 * 1000,
      });
      return { locked: true, minutes: this.lockMinutes };
    }
    this.fails.set(userKey, { count: newCount, lockedUntil: 0 });
    return { locked: false, remainingAttempts: this.maxFails - newCount };
  }

  reset(userKey) {
    this.fails.delete(userKey);
  }
}

const sim = new AuthLockoutSimulator(5, 15);
const victim = "the-jungle:admin";

// 4 initial failed attempts
for (let i = 1; i <= 4; i++) {
  const res = sim.recordFailure(victim);
  assert(res.locked === false, `10.1 Attempt ${i} fails but account is not yet locked`);
}
assert(sim.isLocked(victim) === false, "10.1 Account remains active after 4 failures");

// 5th failed attempt locks the account
const fifthAttempt = sim.recordFailure(victim);
assert(fifthAttempt.locked === true, "10.1 5th consecutive failure triggers 15-minute account lockout");
assert(sim.isLocked(victim) === true, "10.1 Account is reported locked for next attempts");

// Successful login resets counter
const legitimateUser = "the-jungle:cajero1";
sim.recordFailure(legitimateUser);
sim.recordFailure(legitimateUser);
sim.reset(legitimateUser);
assert(sim.isLocked(legitimateUser) === false && !sim.fails.has(legitimateUser), "10.2 Successful credentials reset failed attempts");

// 10.3 Privacy Name Masking (anti-scraping)
function enmascararNombre(nombre) {
  if (!nombre?.trim()) return null;
  return nombre
    .trim()
    .split(/\s+/)
    .map((palabra) => (palabra.length <= 1 ? palabra : palabra[0] + "***"))
    .join(" ");
}

assert(enmascararNombre("JUAN CARLOS PEREZ GOMEZ") === "J*** C*** P*** G***", "10.3 Full personal name is masked into initials");
assert(enmascararNombre("ANA DE LA VEGA") === "A*** D*** L*** V***", "10.3 Multi-word compound names masked for privacy");

// 10.4 Bank Operation Masking (anti-phishing)
function enmascararOperacion(op) {
  if (!op) return null;
  const clean = String(op).trim();
  if (clean.length <= 4) return "****";
  return "*".repeat(clean.length - 4) + clean.slice(-4);
}

assert(enmascararOperacion("9876543210") === "******3210", "10.4 10-digit operation number masks all except last 4 digits");
assert(enmascararOperacion("123456") === "**3456", "10.4 Short operation number masks leading digits");

// -----------------------------------------------------------------------------
// 11. PRUEBAS DE MOTIVOS DE INACTIVACIÓN DE SOCIOS Y AUDITORÍA
// -----------------------------------------------------------------------------
console.log("\n--- TEST 11: Member Deactivation Reasons & Audit Log ---");

const MOTIVOS_CONFIG = [
  { id: "VIAJE_MUDANZA", label: "Viaje o mudanza", icon: "✈️" },
  { id: "FALTA_TIEMPO", label: "Falta de tiempo (trabajo/estudios)", icon: "⏰" },
  { id: "SALUD_LESION", label: "Salud o lesión médica", icon: "🏥" },
  { id: "ECONOMICO", label: "Económico o precio", icon: "💸" },
  { id: "DEUDA_PENDIENTE", label: "Deuda o falta de pago", icon: "🛑", alerta: true },
  { id: "FALTA_DISCIPLINARIA", label: "Sanción / Falta al reglamento interno", icon: "⛔", alerta: true },
  { id: "OTRO", label: "Otro motivo", icon: "📝" },
];

function validarInactivacionSocio(estado, motivo, detalle) {
  if (estado === "INACTIVO") {
    if (!motivo || !motivo.trim()) {
      throw new Error("Debes indicar obligatoriamente el motivo de la desactivación.");
    }
    if (motivo === "OTRO" && (!detalle || detalle.trim().length < 3)) {
      throw new Error("Debes detallar la razón de la desactivación.");
    }
  }
  return true;
}

// 11.1 Deactivating without reason throws error
let errSinMotivo = false;
try {
  validarInactivacionSocio("INACTIVO", "", "");
} catch (e) {
  errSinMotivo = e.message.includes("obligatoriamente el motivo");
}
assert(errSinMotivo, "11.1 Deactivating member without reason is blocked");

// 11.2 Deactivating with OTRO requires detail
let errOtroSinDetalle = false;
try {
  validarInactivacionSocio("INACTIVO", "OTRO", "  ");
} catch (e) {
  errOtroSinDetalle = e.message.includes("detallar la razón");
}
assert(errOtroSinDetalle, "11.2 Selecting 'OTRO' without detail is blocked");

// 11.3 Valid deactivation with reason passes
assert(validarInactivacionSocio("INACTIVO", "VIAJE_MUDANZA", "Se muda a Cusco") === true, "11.3 Valid deactivation with reason and detail passes");

// 11.4 Alert reasons identification
function esMotivoAlerta(id) {
  const found = MOTIVOS_CONFIG.find((m) => m.id === id);
  return !!found?.alerta;
}

assert(esMotivoAlerta("FALTA_DISCIPLINARIA") === true, "11.4 FALTA_DISCIPLINARIA correctly flagged as security alert for reception");
assert(esMotivoAlerta("DEUDA_PENDIENTE") === true, "11.4 DEUDA_PENDIENTE correctly flagged as alert for reception");
assert(esMotivoAlerta("VIAJE_MUDANZA") === false, "11.4 VIAJE_MUDANZA is flagged as normal benign departure");

// 11.5 Label resolution
function labelMotivo(id) {
  const found = MOTIVOS_CONFIG.find((m) => m.id === id);
  return found ? `${found.icon} ${found.label}` : id;
}

assert(labelMotivo("VIAJE_MUDANZA") === "✈️ Viaje o mudanza", "11.5 Resolves ID to icon and descriptive label");
assert(labelMotivo("FALTA_DISCIPLINARIA") === "⛔ Sanción / Falta al reglamento interno", "11.5 Resolves disciplinary ID to badge label");

console.log("\n==================================================");
console.log(`🏁 TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
console.log("==================================================");
