import { normalizarTexto } from './busqueda';
import { pesos } from './precio';
import { Opcion, Producto } from './tienda';

export interface LineaCarrito {
  producto: Producto;
  opcion: Opcion;
  cantidad: number;
  /** Había más en el carrito que en stock */
  recortada: boolean;
}

export interface DatosPedido {
  nombre: string;
  nota: string;
}

/** Textos que se mandan por WhatsApp. Los asteriscos marcan negrita. */
export const mensajeGeneral = (): string => '¡Hola Alquimia! Quería hacer una consulta.';

export const mensajeBusqueda = (q: string): string =>
  `¡Hola Alquimia! Estoy buscando “${q || 'un producto'}” y no lo encontré en el catálogo. ¿Lo tienen?`;

/** El nombre cargado casi siempre ya trae la medida: solo se agrega si falta */
function nombreCompleto({ fila }: Opcion): string {
  const nombre = fila.nombre.trim();
  const tamano = (fila.tamano ?? '').trim();
  return !tamano || normalizarTexto(nombre).includes(normalizarTexto(tamano)) ? nombre : `${nombre} - ${tamano}`;
}

export function mensajeProducto(p: Producto, o: Opcion | null): string {
  const nombre = o ? nombreCompleto(o) : p.nombre;
  const agotado = o ? !o.stock : !p.disponible;
  return agotado
    ? `¡Hola Alquimia! ¿Va a volver a entrar este producto?: *${nombre}*`
    : `¡Hola Alquimia! Quería hacer una consulta sobre el producto: *${nombre}*`;
}

export const totales = (lineas: LineaCarrito[]): { tarjeta: number; efectivo: number } => ({
  tarjeta: lineas.reduce((s, l) => s + l.opcion.precio * l.cantidad, 0),
  efectivo: lineas.reduce((s, l) => s + l.opcion.efectivo * l.cantidad, 0),
});

export function mensajePedido(lineas: LineaCarrito[], d: DatosPedido): string {
  const total = totales(lineas);
  return [
    '¡Hola Alquimia! Estoy interesado en estos productos:',
    '',
    ...lineas.flatMap((l, i) => [
      `${i + 1}. *${nombreCompleto(l.opcion)}* (x${l.cantidad})`,
      `   💳 Tarjeta: ${pesos(l.opcion.precio * l.cantidad)}`,
      `   💵 Efectivo: ${pesos(l.opcion.efectivo * l.cantidad)}`,
      '',
    ]),
    '*TOTAL*',
    `💳 *Tarjeta:* ${pesos(total.tarjeta)}`,
    `💵 *Efectivo/Transferencia:* ${pesos(total.efectivo)}`,
    ...(d.nombre.trim() || d.nota.trim() ? [''] : []),
    ...(d.nombre.trim() ? [`Nombre: ${d.nombre.trim()}`] : []),
    ...(d.nota.trim() ? [`Aclaración: ${d.nota.trim()}`] : []),
  ].join('\n');
}
