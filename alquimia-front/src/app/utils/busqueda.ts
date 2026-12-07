// Lógica única para todos los buscadores de la app.

export interface Consulta {
  texto: string;
  palabras: string[];
}

interface ProductoBuscable {
  nombre?: string | null;
  codigo_barra?: string | null;
  codigo_proveedor?: string | null;
  proveedor?: string | null;
  categoria?: string | null;
  tamano?: string | null;
}

/** Sin acentos ni mayúsculas, y con las medidas escritas siempre igual ("1,40 x 2" -> "1.40x2"). */
export function normalizarTexto(texto: string | null | undefined): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d) ?x ?(?=\d)/g, '$1x');
}

/** "vasos" -> "vaso", "jarrones" -> "jarron". Así el plural también encuentra el singular. */
function aSingular(palabra: string): string {
  if (!/^[a-z]{3,}s$/.test(palabra)) return palabra;
  return /[lnrd]es$/.test(palabra) && palabra.length > 4 ? palabra.slice(0, -2) : palabra.slice(0, -1);
}

export function prepararConsulta(entrada: string | null | undefined): Consulta {
  const texto = normalizarTexto(entrada);
  return { texto, palabras: texto ? texto.split(' ').map(aSingular) : [] };
}

/** Todas las palabras buscadas tienen que aparecer en alguno de los campos, en cualquier orden. */
export function coincideTexto(consulta: Consulta, ...campos: (string | null | undefined)[]): boolean {
  const texto = normalizarTexto(campos.filter(Boolean).join(' '));
  return consulta.palabras.every((p) => texto.includes(p));
}

// Se normaliza cada producto una sola vez: con miles de productos, escribir sigue siendo fluido
const indices = new WeakMap<object, { texto: string; codigos: string[] }>();

function indiceDe(producto: ProductoBuscable) {
  let indice = indices.get(producto);
  if (!indice) {
    indice = {
      texto: normalizarTexto(
        [producto.nombre, producto.tamano, producto.categoria, producto.proveedor].filter(Boolean).join(' '),
      ),
      codigos: [producto.codigo_barra, producto.codigo_proveedor].filter(Boolean).map(normalizarTexto),
    };
    indices.set(producto, indice);
  }
  return indice;
}

/**
 * Busca por nombre, tamaño, categoría, proveedor y códigos. Las palabras cortas no se buscan
 * dentro de los códigos: si no, "mantel 2" traería todo mantel con un 2 en el código de barras.
 */
export function coincideProducto(producto: ProductoBuscable, consulta: Consulta): boolean {
  if (!consulta.texto) return true;
  const { texto, codigos } = indiceDe(producto);
  return (
    codigos.some((c) => c.includes(consulta.texto)) ||
    consulta.palabras.every((p) => texto.includes(p) || (p.length >= 4 && codigos.some((c) => c.includes(p))))
  );
}

/** Producto cuyo código es exactamente el escrito o escaneado. Si un código de proveedor se repite, no adivina. */
export function buscarPorCodigo<T extends ProductoBuscable>(productos: T[], codigo: string): T | undefined {
  const buscado = normalizarTexto(codigo);
  if (!buscado) return undefined;
  const porBarra = productos.find((p) => normalizarTexto(p.codigo_barra) === buscado);
  if (porBarra) return porBarra;
  const porProveedor = productos.filter((p) => normalizarTexto(p.codigo_proveedor) === buscado);
  return porProveedor.length === 1 ? porProveedor[0] : undefined;
}
