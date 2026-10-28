import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import Tesseract from "tesseract.js";
import { BusinessError } from "@/lib/action";
import { empresaActual } from "@/lib/tenant";
import { leerBytes, nombreDeUrl, uploadsDir } from "@/server/storage";

// ─────────────────────────────────────────────────────────────────────────────
// 1. OPCIÓN C: Perceptual Hashing (dHash) - Detección de Vouchers Duplicados
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula el hash perceptual de diferencia (dHash, 64 bits) de una imagen.
 * Reduce la imagen a 9x8 en escala de grises y compara gradientes de píxeles contiguos.
 */
export async function calcularDHash(buffer: Buffer): Promise<string> {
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

/**
 * Calcula la distancia de Hamming (número de bits diferentes) entre dos hashes hex de 64 bits.
 * Distancia <= 4 significa imágenes visualmente idénticas o con mínima compresión / recorte.
 */
export function distanciaHamming(hashA: string, hashB: string): number {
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

type RegistroHash = {
  hash: string;
  url: string;
  empresaId: number;
  numeroOperacion?: string;
  fecha: string;
};

// Caché en memoria de hashes conocidos
const memoriaHashes = new Map<string, RegistroHash>();
let archivoCargado = false;

function rutaArchivoHashes() {
  return path.join(uploadsDir(), ".hashes_comprobantes.json");
}

async function cargarHashesPersistidos() {
  if (archivoCargado) return;
  archivoCargado = true;
  try {
    const contenido = await fs.readFile(rutaArchivoHashes(), "utf-8");
    const arr: RegistroHash[] = JSON.parse(contenido);
    for (const r of arr) memoriaHashes.set(r.hash, r);
  } catch {
    // Archivo no existe o vacío
  }
}

async function guardarHashEnRegistro(registro: RegistroHash) {
  memoriaHashes.set(registro.hash, registro);
  try {
    const dir = uploadsDir();
    await fs.mkdir(dir, { recursive: true });
    const todos = Array.from(memoriaHashes.values()).slice(-2000); // Guardar los últimos 2000
    await fs.writeFile(rutaArchivoHashes(), JSON.stringify(todos, null, 2), "utf-8");
  } catch (err) {
    console.error("Error al persistir hash de comprobante", err);
  }
}

/**
 * Verifica si el comprobante ya fue usado previamente en el mismo gimnasio.
 * Si detecta una coincidencia con distancia <= 4 bits, lanza error de negocio.
 */
export async function verificarDuplicidadComprobante(
  buffer: Buffer,
  url: string,
  empresaId: number,
  numeroOperacion?: string,
): Promise<string> {
  await cargarHashesPersistidos();
  const nuevoHash = await calcularDHash(buffer);

  for (const existente of memoriaHashes.values()) {
    if (existente.empresaId !== empresaId) continue;
    // Si la URL es la misma (mismo request de edición), permitir
    if (existente.url === url) continue;

    const distancia = distanciaHamming(nuevoHash, existente.hash);
    if (distancia <= 4) {
      throw new BusinessError(
        "Este comprobante de pago ya fue utilizado en otra solicitud. Cada compra requiere un comprobante nuevo y único.",
      );
    }
  }

  // Si no está duplicado, registramos el nuevo hash
  await guardarHashEnRegistro({
    hash: nuevoHash,
    url,
    empresaId,
    numeroOperacion,
    fecha: new Date().toISOString(),
  });

  return nuevoHash;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. OPCIÓN B: OCR Local con Palabras Clave Bancarias Peruanas
// ─────────────────────────────────────────────────────────────────────────────

const ENTIDADES_BANCARIAS = [
  "yape",
  "plin",
  "bcp",
  "bbva",
  "interbank",
  "scotiabank",
  "banco de credito",
  "banco de crédito",
  "banco de la nacion",
  "banco de la nación",
  "banbif",
  "pichincha",
  "caja arequipa",
  "caja piura",
  "caja huancayo",
  "caja cusco",
];

const TERMINOS_VOUCHER = [
  "constancia",
  "comprobante",
  "operación",
  "operacion",
  "transferencia",
  "yapeaste",
  "pago realizado",
  "exitoso",
  "exitosa",
  "monto",
  "importe",
  "destino",
  "recibiste",
  "enviaste",
  "titular",
  "soles",
  "s/",
  "s/.",
  "cuenta de origen",
  "cuenta destino",
  "celular",
  "billetera",
];

export type ResultadoOCR = {
  esValido: boolean;
  texto: string;
  entidadDetectada: string | null;
  terminosCoincidentes: string[];
  montoDetectado: number | null;
  numeroOperacionCoincide: boolean;
};

/**
 * Optimiza la imagen para OCR: reduce a ancho máx 600 px y escala de grises
 * para que Tesseract procese en menos de 1 segundo sin sobrecargar la CPU.
 */
async function preprocesarParaOCR(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize({ width: 600, fit: "inside", withoutEnlargement: true })
    .grayscale()
    .normalize()
    .png()
    .toBuffer();
}

/**
 * Analiza la imagen con heurísticas instantáneas y Tesseract OCR con timeout estricto.
 */
export async function verificarOCRComprobante(
  buffer: Buffer,
  opciones?: { numeroOperacion?: string; montoEsperado?: number },
): Promise<ResultadoOCR> {
  // 1. FILTRO INSTANTÁNEO (< 5 ms): Aspect Ratio de Pantalla de Celular
  // Las constancias legítimas de Yape, Plin y banca móvil son capturas verticales de celular (ratio >= 1.25).
  // Las fotos de productos (como suplementos), fotos cuadradas o memes tienen ratio <= 1.1 y se rechazan al instante.
  const meta = await sharp(buffer).metadata();
  const ancho = meta.width ?? 1;
  const alto = meta.height ?? 1;
  const ratio = alto / ancho;

  if (ratio < 1.2) {
    throw new BusinessError(
      "La imagen adjuntada es cuadrada o apaisada. Las constancias de Yape, Plin y transferencias son capturas verticales de celular. Por favor sube la captura completa de tu comprobante.",
    );
  }

  // 2. OCR con Timeout Estricto (máximo 4 segundos) para jamás congelar la UI
  let textoLimpio = "";

  try {
    const optimizado = await preprocesarParaOCR(buffer);
    const ocrPromise = Tesseract.recognize(optimizado, "eng");
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("OCR_TIMEOUT")), 4000),
    );
    const result = await Promise.race([ocrPromise, timeoutPromise]);
    textoLimpio = (result.data.text ?? "").toLowerCase().replace(/\s+/g, " ");
  } catch (err) {
    console.warn("[OCR] Tesseract timeout o no disponible, continuando:", err);
    // Si el OCR excede los 4 segundos o falla el worker, no bloqueamos al cliente
    return {
      esValido: true,
      texto: "",
      entidadDetectada: null,
      terminosCoincidentes: [],
      montoDetectado: null,
      numeroOperacionCoincide: false,
    };
  }

  // 1. Detección de entidad bancaria
  let entidadDetectada: string | null = null;
  for (const ent of ENTIDADES_BANCARIAS) {
    if (textoLimpio.includes(ent)) {
      entidadDetectada = ent.toUpperCase();
      break;
    }
  }

  // 2. Detección de términos de voucher
  const terminosCoincidentes = TERMINOS_VOUCHER.filter((term) => textoLimpio.includes(term));

  // 3. Verificación de N° de operación (si fue proporcionado)
  let numeroOperacionCoincide = false;
  if (opciones?.numeroOperacion && opciones.numeroOperacion.length >= 5) {
    const numOp = opciones.numeroOperacion.trim();
    if (textoLimpio.includes(numOp) || textoLimpio.includes(numOp.slice(-5))) {
      numeroOperacionCoincide = true;
    }
  }

  // 4. Búsqueda de monto aproximado
  let montoDetectado: number | null = null;
  const matchMonto = textoLimpio.match(/s\/?\.?\s*([0-9]+(?:\.[0-9]{2})?)/);
  if (matchMonto && matchMonto[1]) {
    montoDetectado = parseFloat(matchMonto[1]);
  }

  // Regla de decisión:
  // Para ser considerado comprobante debe tener:
  // - Al menos una entidad bancaria reconocida O
  // - Al menos 2 términos típicos de comprobante (ej: "constancia" y "transferencia")
  const tieneEntidad = Boolean(entidadDetectada);
  const tieneTerminosSuficientes = terminosCoincidentes.length >= 2;
  const esValido = tieneEntidad || tieneTerminosSuficientes || numeroOperacionCoincide;

  if (!esValido) {
    throw new BusinessError(
      "La imagen subida no parece ser un comprobante de pago o transferencia bancaria válida (Yape, Plin, BCP, BBVA, etc.). Por favor sube una captura clara y legible de tu constancia.",
    );
  }

  // Si se envió un monto esperado y logramos detectar un monto con alta certeza mucho menor
  if (
    opciones?.montoEsperado &&
    montoDetectado !== null &&
    montoDetectado > 0 &&
    opciones.montoEsperado > 0
  ) {
    // Si transfirió menos del 50% del total esperado, es una alerta grave
    if (montoDetectado < opciones.montoEsperado * 0.7) {
      throw new BusinessError(
        `El comprobante detecta un monto de S/ ${montoDetectado.toFixed(2)}, pero el total de tu pedido es de S/ ${opciones.montoEsperado.toFixed(2)}. Por favor adjunta el comprobante con el monto correcto.`,
      );
    }
  }

  return {
    esValido: true,
    texto: textoLimpio,
    entidadDetectada,
    terminosCoincidentes,
    montoDetectado,
    numeroOperacionCoincide,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Función Maestra: Validar Comprobante Completo
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Valida un comprobante aplicando tanto la detección de duplicados (Opción C)
 * como la verificación de contenido bancario por OCR (Opción B).
 */
export async function validarComprobantePago(
  url: string,
  opciones?: { numeroOperacion?: string; montoEsperado?: number },
) {
  const empresaId = await empresaActual();
  const nombre = nombreDeUrl(url);
  if (!nombre) {
    throw new BusinessError("Comprobante inválido o no encontrado.");
  }

  const buffer = await leerBytes(nombre);
  if (!buffer || buffer.length === 0) {
    throw new BusinessError("No se pudo leer la imagen del comprobante de pago.");
  }

  // 1. Opción C: Evitar que suban el mismo voucher dos veces
  await verificarDuplicidadComprobante(buffer, url, empresaId, opciones?.numeroOperacion);

  // 2. Opción B: Analizar que la imagen sea realmente un voucher bancario
  await verificarOCRComprobante(buffer, opciones);
}
