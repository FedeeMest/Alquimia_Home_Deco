/** Fecha de hoy en hora local (AAAA-MM-DD). toISOString() usa UTC: en Argentina, después de las 21 h da el día siguiente. */
export function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
