/** 155000 -> "$ 155.000", con espacio fijo para que no se corte en dos renglones */
export const pesos = (n: number): string => '$\u00a0' + Math.round(n).toLocaleString('es-AR');

/** Saca puntos y letras: "24.900" -> 24900. Vacío -> null */
export function aNumero(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '').slice(0, 10);
  return digitos ? Number(digitos) : null;
}

export const conPuntos = (n: number | null): string => (n === null ? '' : n.toLocaleString('es-AR'));
