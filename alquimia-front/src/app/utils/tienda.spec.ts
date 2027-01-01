import { fotoCloudinary } from './foto';
import { aConsultado, completar, mensajeBusqueda, mensajeProductos, ORIGINALES } from './mensajes';
import { agrupar, aTarjeta, categoriasDe, Fila, filtrar, SIN_FILTROS, sinMedida } from './tienda';

const fila = (id: number, nombre: string, precio: number, stock: number, extra: Partial<Fila> = {}): Fila => ({
  ...{ id, nombre, precio, precio_tarjeta: precio, precio_efectivo: precio - 1000, stock, disponible: stock > 0 },
  ...{ categoria: 'Manteles', imagenUrl: `https://res.cloudinary.com/x/image/upload/v1/f/${id}.jpg`, grupo_variante: null, tamano: null },
  ...extra,
});

// Nombres tal como están cargados hoy
const trigo = [
  fila(771, 'MANTEL ANTIMANCHAS REDONDO - TRIGO BEIGE - DE 1,80 MTS', 94000, 0, { grupo_variante: 'TRIGO BEIGE', tamano: '1,80 Redondo' }),
  fila(780, 'MANTEL ANTIMANCHAS GABARDINA - TRIGO BEIGE - 3,00 X 1,40 MTS', 94000, 1, { grupo_variante: 'TRIGO BEIGE', tamano: '3,00 X 1,40' }),
  fila(777, 'MANTEL ANTIMANCHAS GABARDINA - TRIGO BEIGE - 1,00 X 1,40 MTS', 32000, 2, { grupo_variante: 'TRIGO BEIGE', tamano: '1,00 X 1,40' }),
];
const difusor = fila(253, 'LINEN BALI', 34000, 2, { categoria: 'Difusores / Aromas' });
const agotado = fila(62, 'KIT REPASADOR MAKE A WISH 2NA', 26000, 0);

describe('catálogo', () => {
  it('saca la medida del nombre en todas las formas en que está cargada', () => {
    expect(sinMedida('MANTEL GABARDINA - MUGUET - 1,80 X 1,80 MTS')).toBe('MANTEL GABARDINA - MUGUET');
    expect(sinMedida('MANTEL GABARDINA - GRIS OSCURO - REDONDO DE 1,80 MTS')).toBe('MANTEL GABARDINA - GRIS OSCURO');
    expect(sinMedida('MANTEL GABARDINA -EUCALIPTUS GRIS - REDONDO 1,45 MTS')).toBe('MANTEL GABARDINA -EUCALIPTUS GRIS');
    expect(sinMedida('MANTEL REDONDO -MARGA BLUE - DE 1,80 MTS')).toBe('MANTEL REDONDO -MARGA BLUE');
    expect(sinMedida('SET X 6 TENEDOR ACERO DORADO')).toBe('SET X 6 TENEDOR ACERO DORADO');
  });

  it('muestra un solo producto por estampado, con los tamaños en orden y lo agotado al final', () => {
    const r = agrupar([agotado, ...trigo, difusor]);
    expect(r.map((p) => p.id)).toEqual([771, 253, 62]);
    expect(r[0].nombre).toBe('MANTEL ANTIMANCHAS GABARDINA - TRIGO BEIGE');
    expect(r[0].opciones.map((o) => o.nombre)).toEqual(['1,00 X 1,40', '3,00 X 1,40', '1,80 Redondo']);
    expect(r[0].fotos[0]).toContain('777.jpg');
  });

  it('junta las fotos de los tamaños sin repetir las compartidas', () => {
    const fotos = ['https://x/2.jpg', 'https://x/3.jpg'];
    const [p] = agrupar(trigo.map((f) => ({ ...f, imagenUrl: 'https://x/1.jpg', fotos })));
    expect(p.fotos).toEqual(['https://x/1.jpg', ...fotos]);
  });

  it('el precio de la tarjeta sale del tamaño que cumple el filtro', () => {
    const [p] = agrupar(trigo);
    expect(aTarjeta(p)).toMatchObject({ precio: 32000, efectivo: 31000, desde: true });
    expect(aTarjeta(p, { min: 80000, max: null, disponible: false })).toMatchObject({ precio: 94000, desde: false });
    expect(aTarjeta(p, { min: 200000, max: null, disponible: false })).toBeNull();
  });

  it('busca por tamaño y código, filtra por categoría y ordena', () => {
    const lista = agrupar([agotado, ...trigo, difusor]);
    expect(categoriasDe(lista).map((c) => [c.slug, c.cantidad])).toEqual([['manteles', 2], ['difusores-aromas', 1]]);
    expect(filtrar(lista, '', { ...SIN_FILTROS, q: 'mantel 3 x 1,40' }).tarjetas.length).toBe(0);
    expect(filtrar(lista, '', { ...SIN_FILTROS, q: 'trigo redondo' }).tarjetas.length).toBe(1);
    expect(filtrar(lista, '', { ...SIN_FILTROS, q: 'difusr' }).aproximado).toBe(true);
    expect(filtrar(lista, 'manteles', { ...SIN_FILTROS, disponible: true }).tarjetas.length).toBe(1);
    const mayor = filtrar(lista, '', { ...SIN_FILTROS, orden: 'mayor' }).tarjetas.map((t) => t.precio);
    expect(mayor).toEqual([34000, 32000, 26000]);
  });

  it('arma la consulta con los textos del local, sin repetir la medida', () => {
    const [mantel, aroma] = agrupar([...trigo, difusor]);
    const uno = aConsultado(mantel, mantel.opciones[0], 'https://a.com');
    const varios = [uno, aConsultado(aroma, aroma.opciones[0], 'https://a.com')];
    const nombre = '*MANTEL ANTIMANCHAS GABARDINA - TRIGO BEIGE - 1,00 X 1,40 MTS*';
    const m = completar({ uno: '  ', varios: 'Buenas:\n{productos}\nGracias', link: true });

    expect(mensajeProductos(ORIGINALES, [])).toBe(ORIGINALES.general);
    expect(mensajeProductos(ORIGINALES, [uno])).toBe(`¡Hola Alquimia! Quería hacer una consulta sobre el producto: ${nombre}`);
    expect(mensajeProductos(m, varios)).toBe(
      `Buenas:\n1. ${nombre}\nhttps://a.com/producto/771?opcion=777\n2. *LINEN BALI*\nhttps://a.com/producto/253\nGracias`,
    );
    expect(mensajeProductos({ ...ORIGINALES, precio: true }, [uno])).toContain(`${nombre} ($\u00a032.000 con tarjeta, $\u00a031.000 en efectivo)`);
    expect(mensajeProductos(ORIGINALES, [aConsultado(mantel, mantel.opciones[2], '')])).toContain('¿Va a volver a entrar');
  });

  it('si borran el lugar del producto, igual lo nombra', () => {
    const p = { nombre: 'Jarra', agotado: false, precio: '', link: '' };
    expect(mensajeProductos(completar({ uno: 'Hola' }), [p])).toBe('Hola *Jarra*');
    expect(mensajeBusqueda(completar({ busqueda: 'Busco {busqueda}, ¿hay?' }), '$& velas')).toBe('Busco $& velas, ¿hay?');
  });

  it('pide la foto recortada solo a Cloudinary', () => {
    expect(fotoCloudinary('https://res.cloudinary.com/x/image/upload/v1/f/1.jpg', 600)).toBe(
      'https://res.cloudinary.com/x/image/upload/e_trim:10:black/c_limit,w_600/f_auto,q_auto/v1/f/1.jpg',
    );
    expect(fotoCloudinary('/assets/a.jpg', 600)).toBe('/assets/a.jpg');
  });
});
