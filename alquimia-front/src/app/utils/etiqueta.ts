import { LOGO_ALTO, LOGO_ANCHO, LOGO_BITS } from './logo-etiqueta';

// Etiqueta de 50 x 30 mm a 203 dpi (8 puntos por mm).
// El cabezal de la B1 tiene 384 puntos (48 mm): una imagen más ancha no entra.
export const ETIQUETA_ANCHO = 384;
export const ETIQUETA_ALTO = 240;

const MARGEN = 12;
const LOGO_X = 32;
const LOGO_Y = 5;
const MAX_LINEAS_NOMBRE = 3;

export interface DatosEtiqueta {
  codigo: string;
  nombre: string;
  /** Vacío: la etiqueta sale sin precio. */
  precio: string;
}

export const MAX_COPIAS = 100;

interface ProductoEtiquetable {
  nombre?: string;
  codigo_barra?: string;
  codigo_proveedor?: string;
}

export function datosDeEtiqueta(producto: ProductoEtiquetable, precio: number | null): DatosEtiqueta {
  return {
    codigo: producto.codigo_barra || producto.codigo_proveedor || 'S/C',
    nombre: producto.nombre || '',
    precio:
      precio === null
        ? ''
        : new Intl.NumberFormat('es-AR', {
            style: 'currency',
            currency: 'ARS',
            maximumFractionDigits: 0,
          }).format(precio),
  };
}

/** Lleva lo que se haya escrito en "cantidad" a un número válido entre 1 y MAX_COPIAS. */
export function normalizarCopias(valor: unknown): number {
  return Math.min(MAX_COPIAS, Math.max(1, Math.floor(Number(valor) || 1)));
}

/** Logo arriba a la izquierda, precio (opcional) arriba a la derecha, código al medio y nombre abajo. */
export function dibujarEtiqueta(canvas: HTMLCanvasElement, datos: DatosEtiqueta) {
  canvas.width = ETIQUETA_ANCHO;
  canvas.height = ETIQUETA_ALTO;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, ETIQUETA_ANCHO, ETIQUETA_ALTO);
  ctx.fillStyle = 'black';
  ctx.textBaseline = 'middle';

  dibujarLogo(ctx);

  ctx.textAlign = 'center';
  if (datos.precio) {
    const inicioPrecio = LOGO_X + LOGO_ANCHO + 10;
    const finPrecio = ETIQUETA_ANCHO - MARGEN;
    ajustarFuente(ctx, datos.precio, finPrecio - inicioPrecio, 56, 'bold');
    ctx.fillText(datos.precio, (inicioPrecio + finPrecio) / 2, 72);
  }

  ajustarFuente(ctx, datos.codigo, ETIQUETA_ANCHO - MARGEN * 2, 22);
  ctx.fillText(datos.codigo, ETIQUETA_ANCHO / 2, 152);

  ctx.textAlign = 'left';
  ajustarNombre(ctx, datos.nombre).forEach((linea, i) => ctx.fillText(linea, MARGEN, 178 + i * 23));

  pasarABlancoYNegro(ctx);
}

function dibujarLogo(ctx: CanvasRenderingContext2D) {
  const bytes = atob(LOGO_BITS);
  const bytesPorFila = Math.ceil(LOGO_ANCHO / 8);
  for (let y = 0; y < LOGO_ALTO; y++) {
    for (let x = 0; x < LOGO_ANCHO; x++) {
      const byte = bytes.charCodeAt(y * bytesPorFila + (x >> 3));
      if (byte & (128 >> (x & 7))) ctx.fillRect(LOGO_X + x, LOGO_Y + y, 1, 1);
    }
  }
}

/** Achica la letra hasta que el texto entre en el ancho disponible. */
function ajustarFuente(ctx: CanvasRenderingContext2D, texto: string, ancho: number, maximo: number, peso = 'normal') {
  for (let px = maximo; px >= 10; px -= 2) {
    ctx.font = `${peso} ${px}px Arial, sans-serif`;
    if (ctx.measureText(texto).width <= ancho) return;
  }
}

/** Si el nombre no entra en tres renglones, achica un poco la letra; recién después lo corta. */
function ajustarNombre(ctx: CanvasRenderingContext2D, nombre: string): string[] {
  let lineas: string[] = [];
  for (let px = 22; px >= 17; px--) {
    ctx.font = `${px}px Arial, sans-serif`;
    lineas = partirEnLineas(ctx, nombre);
    if (lineas.length <= MAX_LINEAS_NOMBRE) return lineas;
  }
  const visibles = lineas.slice(0, MAX_LINEAS_NOMBRE);
  let ultima = visibles[MAX_LINEAS_NOMBRE - 1];
  while (ultima && !entra(ctx, ultima + '…')) ultima = ultima.slice(0, -1);
  visibles[MAX_LINEAS_NOMBRE - 1] = ultima.trimEnd() + '…';
  return visibles;
}

const entra = (ctx: CanvasRenderingContext2D, texto: string) =>
  ctx.measureText(texto).width <= ETIQUETA_ANCHO - MARGEN * 2;

/** Corta entre palabras; solo parte una palabra si es más larga que el renglón. */
function partirEnLineas(ctx: CanvasRenderingContext2D, texto: string): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (let palabra of texto.trim().split(/\s+/)) {
    const candidata = actual ? `${actual} ${palabra}` : palabra;
    if (entra(ctx, candidata)) {
      actual = candidata;
      continue;
    }
    if (actual) lineas.push(actual);
    while (!entra(ctx, palabra)) {
      let corte = palabra.length - 1;
      while (corte > 1 && !entra(ctx, palabra.slice(0, corte))) corte--;
      lineas.push(palabra.slice(0, corte));
      palabra = palabra.slice(corte);
    }
    actual = palabra;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * La impresora no tiene grises: cualquier punto que no sea blanco puro sale negro.
 * Sin este paso, el suavizado de las letras las imprime engordadas y borroneadas.
 */
function pasarABlancoYNegro(ctx: CanvasRenderingContext2D) {
  const imagen = ctx.getImageData(0, 0, ETIQUETA_ANCHO, ETIQUETA_ALTO);
  const d = imagen.data;
  for (let i = 0; i < d.length; i += 4) {
    const gris = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = gris < 128 ? 0 : 255;
    d[i + 3] = 255;
  }
  ctx.putImageData(imagen, 0, 0);
}
