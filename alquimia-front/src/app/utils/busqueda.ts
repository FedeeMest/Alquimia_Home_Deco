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

// ===== Búsqueda tolerante a errores de tipeo =====

/** Distancia entre dos palabras (letras cambiadas, de más, de menos o invertidas). Corta apenas supera el máximo. */
function distancia(a: string, b: string, maximo: number): number {
  if (Math.abs(a.length - b.length) > maximo) return maximo + 1;
  const prev2 = new Array(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    let minFila = i;
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, actual[j - 1] + 1, prev[j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      actual[j] = v;
      if (v < minFila) minFila = v;
    }
    if (minFila > maximo) return maximo + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = actual;
  }
  return prev[b.length];
}

/** Cuántos errores se aceptan según el largo de la palabra: ninguno en palabras cortas. */
function erroresPermitidos(palabra: string): number {
  if (palabra.length < 4 || /\d/.test(palabra)) return 0;
  return palabra.length <= 6 ? 1 : 2;
}

/** Una palabra buscada "se parece" a alguna palabra del producto (o al comienzo de una). */
function palabraParecida(buscada: string, palabrasProducto: string[]): boolean {
  const max = erroresPermitidos(buscada);
  if (max === 0) return false;
  return palabrasProducto.some((w) =>
    distancia(buscada, w, max) <= max ||
    (w.length > buscada.length && distancia(buscada, w.slice(0, buscada.length), max) <= max),
  );
}

const palabrasIndice = new WeakMap<object, string[]>();

function coincideParecido(producto: ProductoBuscable, consulta: Consulta): boolean {
  const { texto } = indiceDe(producto);
  let palabras = palabrasIndice.get(producto);
  if (!palabras) {
    palabras = texto.split(/[^a-z0-9.]+/).filter((w) => w.length >= 3).map(aSingular);
    palabrasIndice.set(producto, palabras);
  }
  return consulta.palabras.every((p) => texto.includes(p) || palabraParecida(p, palabras!));
}

export interface ResultadoBusqueda<T> {
  items: T[];
  /** true si no hubo coincidencias exactas y se muestran resultados parecidos ("mantl" -> mantel) */
  aproximado: boolean;
}

/**
 * Filtra productos con la búsqueda normal y, si no encuentra nada, prueba con
 * palabras parecidas para tolerar errores de tipeo.
 */
export function filtrarProductos<T>(
  lista: T[],
  consulta: Consulta,
  producto: (item: T) => ProductoBuscable = (x) => x as unknown as ProductoBuscable,
): ResultadoBusqueda<T> {
  if (!consulta.texto) return { items: lista, aproximado: false };
  const exactos = lista.filter((x) => coincideProducto(producto(x), consulta));
  if (exactos.length > 0 || !consulta.palabras.some((p) => erroresPermitidos(p) > 0)) {
    return { items: exactos, aproximado: false };
  }
  const parecidos = lista.filter((x) => coincideParecido(producto(x), consulta));
  return { items: parecidos, aproximado: parecidos.length > 0 };
}
