import { filtrarProductos, normalizarTexto, prepararConsulta } from './busqueda';

/** Un producto tal como llega del backend: una fila por tamaño. */
export interface Fila {
  id: number;
  nombre: string;
  codigo_barra?: string | null;
  precio: number;
  precio_efectivo?: number | null;
  precio_tarjeta?: number | null;
  imagenUrl?: string | null;
  fotos?: string[] | null;
  categoria?: string | null;
  proveedor?: string | null;
  stock?: number | null;
  disponible?: boolean;
  descripcion?: string | null;
  grupo_variante?: string | null;
  tamano?: string | null;
}

/** Cada tamaño que se puede comprar. Su id es el del producto en el sistema. */
export interface Opcion {
  id: number;
  nombre: string;
  /** Precio con tarjeta */
  precio: number;
  efectivo: number;
  stock: number;
  foto: string;
  descripcion: string;
  fila: Fila;
}

/** Lo que ve el visitante: un estampado con todos sus tamaños. */
export interface Producto {
  id: number;
  nombre: string;
  categoria: string;
  categoriaSlug: string;
  descripcion: string;
  fotos: string[];
  opciones: Opcion[];
  disponible: boolean;
  /** Textos por los que se lo puede encontrar */
  buscable: { nombre: string; categoria: string; proveedor: string; tamano: string; codigo_barra: string };
}

export interface Categoria {
  slug: string;
  nombre: string;
  cantidad: number;
}

export type Orden = 'relevantes' | 'menor' | 'mayor' | 'nombre';

export interface Filtros {
  q: string;
  min: number | null;
  max: number | null;
  orden: Orden;
  disponible: boolean;
}

export const SIN_FILTROS: Filtros = { q: '', min: null, max: null, orden: 'relevantes', disponible: false };

/** Lo que muestra una tarjeta. Una por producto, nunca una por tamaño. */
export interface Tarjeta {
  producto: Producto;
  precio: number;
  efectivo: number;
  /** Hay tamaños con distintos precios */
  desde: boolean;
}

export const slug = (texto: string): string =>
  normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const UNIDAD = String.raw`(?:mts?|cms?|m)?\.?`;
const MEDIDA_AL_FINAL = new RegExp(
  String.raw`\s*-?\s*(?:${NUM}\s*${UNIDAD}\s*[x×]\s*${NUM}|(?:redondo\s+)?de\s+${NUM}|redondo\s+${NUM})\s*${UNIDAD}\s*$`,
  'i',
);

/** "MANTEL HOJAS - 2,50 X 1,40 MTS" -> "MANTEL HOJAS" */
export const sinMedida = (nombre: string): string => nombre.replace(MEDIDA_AL_FINAL, '').trim() || nombre.trim();

/** El nombre que más se repite entre los tamaños. "Redondo" solo queda si lo son todos. */
function nombreComun(filas: Fila[]): string {
  if (filas.length === 1) return filas[0].nombre.trim();
  const veces = new Map<string, number>();
  for (const f of filas) {
    const n = sinMedida(f.nombre);
    veces.set(n, (veces.get(n) ?? 0) + 1);
  }
  const esRedondo = (n: string) => /\bredondo\b/i.test(n);
  const [nombre] = [...veces].sort((a, b) => b[1] - a[1] || Number(esRedondo(a[0])) - Number(esRedondo(b[0])))[0];
  return veces.size > 1 && esRedondo(nombre) ? nombre.replace(/\s*\bredondo\b/i, '').trim() : nombre;
}

/** Rectangulares de menor a mayor y después los redondos */
function ordenDeTamano(t: string | null | undefined): number {
  const [a = 0, b = a] = (t?.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  return a * b + (/redond/i.test(t ?? '') ? 1e9 : 0);
}

function aOpcion(fila: Fila, nombre: string): Opcion {
  const precio = Number(fila.precio_tarjeta || fila.precio) || 0;
  return {
    id: fila.id,
    nombre,
    precio,
    efectivo: Number(fila.precio_efectivo) || precio,
    stock: fila.disponible === false ? 0 : Math.max(0, Number(fila.stock) || 0),
    foto: fila.imagenUrl ?? '',
    descripcion: (fila.descripcion ?? '').trim(),
    fila,
  };
}

function aProducto(filas: Fila[]): Producto {
  const ordenadas = [...filas].sort((a, b) => ordenDeTamano(a.tamano) - ordenDeTamano(b.tamano));
  const tamanos = ordenadas.map((f) => (f.tamano ?? '').trim());
  // Dos filas con el mismo tamaño, o sin tamaño, se distinguen por su nombre completo
  const opciones = ordenadas.map((f, i) => {
    const unico = tamanos[i] && tamanos.filter((t) => t === tamanos[i]).length === 1;
    return aOpcion(f, unico || filas.length === 1 ? tamanos[i] : f.nombre.trim());
  });
  const categoria = (filas[0].categoria ?? '').trim();
  const conStock = opciones.filter((o) => o.stock > 0);
  const unir = (campo: 'nombre' | 'tamano' | 'proveedor' | 'codigo_barra') => [...new Set(filas.map((f) => f[campo] ?? ''))].join(' ');
  return {
    // El menor: no cambia aunque un tamaño se quede sin stock, así el link compartido sigue igual
    id: Math.min(...filas.map((f) => f.id)),
    nombre: nombreComun(filas),
    categoria,
    categoriaSlug: slug(categoria),
    descripcion: opciones.find((o) => o.descripcion)?.descripcion ?? '',
    // Primero las fotos de lo que hay en stock. Las que comparten varios tamaños salen una sola vez
    fotos: [...new Set([...conStock, ...opciones].flatMap((o) => [o.foto, ...(o.fila.fotos ?? [])]).filter(Boolean))],
    opciones,
    disponible: conStock.length > 0,
    buscable: {
      nombre: unir('nombre'),
      categoria,
      proveedor: unir('proveedor'),
      tamano: unir('tamano'),
      codigo_barra: unir('codigo_barra'),
    },
  };
}

/** Junta los tamaños de cada estampado. Primero lo que se puede comprar y tiene foto; al final, lo agotado. */
export function agrupar(filas: Fila[]): Producto[] {
  const grupos = new Map<string, Fila[]>();
  for (const f of filas) {
    const grupo = normalizarTexto(f.grupo_variante);
    const clave = grupo ? `${slug(f.categoria ?? '')}|${grupo}` : `#${f.id}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
  }
  const peso = (p: Producto) => (p.disponible ? (p.fotos.length ? 0 : 1) : 2);
  return [...grupos.values()].map(aProducto).sort((a, b) => peso(a) - peso(b));
}

/** Las que tienen más productos van primero */
export function categoriasDe(productos: Producto[]): Categoria[] {
  const porSlug = new Map<string, Categoria>();
  for (const p of productos) {
    if (!p.categoriaSlug) continue;
    const c = porSlug.get(p.categoriaSlug) ?? { slug: p.categoriaSlug, nombre: p.categoria, cantidad: 0 };
    c.cantidad++;
    porSlug.set(c.slug, c);
  }
  return [...porSlug.values()].sort((a, b) => b.cantidad - a.cantidad);
}

/**
 * El precio de la tarjeta sale de los tamaños que cumplen el filtro. Así, al pedir "más de 80.000",
 * se ve el precio del tamaño que entra en ese rango y el orden coincide con lo que se lee.
 */
export function aTarjeta(producto: Producto, f: Pick<Filtros, 'min' | 'max' | 'disponible'> = SIN_FILTROS): Tarjeta | null {
  const cumplen = producto.opciones.filter(
    (o) => (f.min === null || o.precio >= f.min) && (f.max === null || o.precio <= f.max) && (!f.disponible || o.stock > 0),
  );
  if (!cumplen.length) return null;
  // Con stock en algún tamaño, el "Desde" es el de uno que se pueda comprar
  const comprables = cumplen.filter((o) => o.stock > 0);
  const opciones = comprables.length ? comprables : cumplen;
  const menor = opciones.reduce((a, b) => (b.precio < a.precio ? b : a));
  return { producto, precio: menor.precio, efectivo: menor.efectivo, desde: opciones.some((o) => o.precio !== menor.precio) };
}

export function filtrar(productos: Producto[], categoria: string, f: Filtros): { tarjetas: Tarjeta[]; aproximado: boolean } {
  const enCategoria = categoria ? productos.filter((p) => p.categoriaSlug === categoria) : productos;
  const { items, aproximado } = filtrarProductos(enCategoria, prepararConsulta(f.q), (p) => p.buscable);
  const tarjetas = items.map((p) => aTarjeta(p, f)).filter((t) => t !== null);
  if (f.orden === 'menor') tarjetas.sort((a, b) => a.precio - b.precio);
  if (f.orden === 'mayor') tarjetas.sort((a, b) => b.precio - a.precio);
  if (f.orden === 'nombre') tarjetas.sort((a, b) => a.producto.nombre.localeCompare(b.producto.nombre, 'es', { numeric: true }));
  return { tarjetas, aproximado };
}

export interface Rango {
  min: number | null;
  max: number | null;
}

/** Tres rangos con una cantidad parecida de productos, en números redondos */
export function rangosDePrecio(productos: Producto[]): Rango[] {
  const precios = productos.flatMap((p) => p.opciones.map((o) => o.precio)).sort((a, b) => a - b);
  if (precios.length < 6) return [];
  const redondo = (n: number) => Math.round(n / 5000) * 5000;
  const a = redondo(precios[Math.floor(precios.length / 3)]);
  const b = redondo(precios[Math.floor((precios.length * 2) / 3)]);
  if (a <= precios[0] || b <= a || b >= precios[precios.length - 1]) return [];
  return [
    { min: null, max: a },
    { min: a, max: b },
    { min: b, max: null },
  ];
}
