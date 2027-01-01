import { normalizarTexto } from './busqueda';
import { pesos } from './precio';
import { aTarjeta, Opcion, Producto } from './tienda';

/** Textos de WhatsApp. Se cambian desde Configuración. Los asteriscos marcan negrita. */
export interface Mensajes {
  /** Consulta por un solo producto. {producto} se reemplaza por su nombre */
  uno: string;
  /** Consulta por varios. {productos} se reemplaza por la lista */
  varios: string;
  agotado: string;
  general: string;
  /** Buscó algo y no lo encontró. {busqueda} es lo que escribió */
  busqueda: string;
  /** Sumar el precio y el link de cada producto */
  precio: boolean;
  link: boolean;
}

export type Texto = 'uno' | 'varios' | 'agotado' | 'general' | 'busqueda';

export const ORIGINALES: Mensajes = {
  uno: '¡Hola Alquimia! Quería hacer una consulta sobre el producto: {producto}',
  varios: '¡Hola Alquimia! Quería hacer una consulta sobre estos productos:\n\n{productos}',
  agotado: '¡Hola Alquimia! ¿Va a volver a entrar este producto?: {producto}',
  general: '¡Hola Alquimia! Quería hacer una consulta.',
  busqueda: '¡Hola Alquimia! Estoy buscando “{busqueda}” y no lo encontré en el catálogo. ¿Lo tienen?',
  precio: false,
  link: false,
};

/** Un texto que falta o quedó vacío usa el original */
export function completar(m: Partial<Mensajes> | null | undefined): Mensajes {
  const textos = (['uno', 'varios', 'agotado', 'general', 'busqueda'] as const).map((t) => [t, m?.[t]?.trim() || ORIGINALES[t]]);
  return { ...Object.fromEntries(textos), precio: !!m?.precio, link: !!m?.link } as Mensajes;
}

/** Lo que hace falta de un producto para nombrarlo en un mensaje */
export interface Consultado {
  nombre: string;
  agotado: boolean;
  precio: string;
  link: string;
}

/** Si al texto le borraron el lugar del dato, el dato va al final: nunca se pierde */
function poner(texto: string, lugar: string, valor: string, separador = ' '): string {
  return texto.includes(lugar) ? texto.split(lugar).join(valor) : `${texto}${separador}${valor}`;
}

export const mensajeBusqueda = (m: Mensajes, q: string): string => poner(m.busqueda, '{busqueda}', q.trim() || 'un producto');

export function mensajeProductos(m: Mensajes, productos: Consultado[]): string {
  const nombrar = (p: Consultado) => `*${p.nombre}*${m.precio ? ` (${p.precio})` : ''}`;
  if (!productos.length) return m.general;
  if (productos.length === 1) {
    const [p] = productos;
    // El link va en su propio renglón: pegado a un punto o a un signo de pregunta podría no abrir
    return poner(p.agotado ? m.agotado : m.uno, '{producto}', nombrar(p)) + (m.link ? `\n\n${p.link}` : '');
  }
  const lista = productos.map((p, i) => `${i + 1}. ${nombrar(p)}${p.agotado ? ' (sin stock)' : ''}${m.link ? `\n${p.link}` : ''}`);
  return poner(m.varios, '{productos}', lista.join('\n'), '\n\n');
}

/** El nombre cargado casi siempre ya trae la medida: solo se agrega si falta */
function nombreCompleto({ fila }: Opcion): string {
  const nombre = fila.nombre.trim();
  const tamano = (fila.tamano ?? '').trim();
  return !tamano || normalizarTexto(nombre).includes(normalizarTexto(tamano)) ? nombre : `${nombre} - ${tamano}`;
}

export function aConsultado(p: Producto, o: Opcion | null, origen: string): Consultado {
  const t = aTarjeta(p)!;
  const { precio, efectivo } = o ?? t;
  const desde = !o && t.desde ? 'desde ' : '';
  return {
    nombre: o ? nombreCompleto(o) : p.nombre,
    agotado: o ? !o.stock : !p.disponible,
    precio: `${desde}${pesos(precio)} con tarjeta${efectivo < precio ? `, ${desde}${pesos(efectivo)} en efectivo` : ''}`,
    link: `${origen}/producto/${p.id}${o && p.opciones.length > 1 ? `?opcion=${o.id}` : ''}`,
  };
}
