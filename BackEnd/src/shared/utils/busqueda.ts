interface OpcionesBusqueda {
    /** Para productos: acepta plurales ("vasos" encuentra "Vaso") y medidas escritas distinto ("1,40x2" = "1.40 x 2"). */
    producto?: boolean;
    /**
     * Códigos: se comparan con la búsqueda entera o con palabras de 4 letras o más. Si no,
     * "mantel 2" traería todo mantel con un 2 en el código de barras.
     */
    codigos?: string[];
    /** Campos como teléfono o CUIT, donde no importan guiones ni espacios. */
    camposNumericos?: string[];
}

// En un LIKE, % y _ son comodines: se escapan para buscarlos como texto
const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, '\\$&');

function aSingular(palabra: string): string {
    if (!/^\p{L}{3,}s$/iu.test(palabra)) return palabra;
    return /[lnrd]es$/i.test(palabra) && palabra.length > 4 ? palabra.slice(0, -2) : palabra.slice(0, -1);
}

/**
 * Condición para el buscador: cada palabra tiene que estar en alguno de los campos,
 * sin importar el orden. Las mayúsculas y los acentos los ignora la propia base.
 * Devuelve null si no hay nada para buscar.
 */
export function filtroBusqueda(entrada: unknown, campos: string[], opciones: OpcionesBusqueda = {}): any | null {
    let texto = typeof entrada === 'string' ? entrada.trim().slice(0, 100) : '';
    if (!texto) return null;
    if (opciones.producto) texto = texto.replace(/(\d)\s*x\s*(?=\d)/gi, '$1x');

    const codigos = opciones.codigos ?? [];
    const palabras = texto.split(/\s+/).map((palabra) => {
        let patron = escaparLike(opciones.producto ? aSingular(palabra) : palabra);
        if (opciones.producto) {
            patron = patron.replace(/(\d)[.,](?=\d)/g, '$1_').replace(/(\d)x(?=\d)/gi, '$1%x%');
        }
        const donde = palabra.length >= 4 ? [...campos, ...codigos] : campos;
        return { $or: donde.map((campo) => ({ [campo]: { $like: `%${patron}%` } })) };
    });
    const alternativas: any[] = [
        { $and: palabras },
        ...codigos.map((campo) => ({ [campo]: { $like: `%${escaparLike(texto)}%` } }))
    ];

    // "11 2345-6789" tiene que encontrar "1123456789" y viceversa
    const digitos = texto.replace(/[\s().+\-\/]/g, '');
    if (opciones.camposNumericos && /^\d{6,}$/.test(digitos)) {
        const patron = `%${digitos.split('').join('%')}%`;
        alternativas.push(...opciones.camposNumericos.map((campo) => ({ [campo]: { $like: patron } })));
    }
    return { $or: alternativas };
}
