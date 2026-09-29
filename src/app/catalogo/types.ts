export type DatosPago = {
  logoUrl: string | null;
  yapeNumber: string | null;
  yapeTitular: string | null;
  numeroCuenta: string | null;
  cuentaTitular: string | null;
  cciNumber: string | null;
};

export type SliderPublico = {
  id: number;
  imagenUrl: string;
  titulo: string | null;
  descripcion: string | null;
  enlaceUrl: string | null;
  textoBoton: string | null;
};

export type ProductoPublico = {
  id: number;
  nombre: string;
  descripcion: string | null;
  imagenUrl: string | null;
  precio: number;
  /** Stock disponible acotado a 20 (máximo por ítem). */
  stock: number;
  categoria: string | null;
};

export type PlanPublico = {
  id: number;
  nombre: string;
  descripcion: string | null;
  imagenUrl: string | null;
  precio: number;
  precioCuota: number | null;
  frecuenciaCobroDias: number | null;
  duracionDias: number;
  permiteCongelamiento: boolean;
};

export type CartItem = {
  productoId: number;
  nombre: string;
  precio: number;
  imagenUrl: string | null;
  cantidad: number;
  stock: number;
};

export type CheckoutTarget = { tipo: "plan"; plan: PlanPublico } | { tipo: "carrito"; items: CartItem[] };
