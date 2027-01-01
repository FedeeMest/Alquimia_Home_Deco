import { EntityManager } from '@mikro-orm/core';
import { Producto } from '../productos/producto.entity.js';
import { Clasificacion, TipoClasificacion } from './clasificacion.entity.js';

// Las que estaban escritas en el formulario. Se cargan una sola vez, cuando la tabla está vacía
const INICIALES: Record<TipoClasificacion, string[]> = {
    categoria: [
        'Vasos', 'Copas', 'Tazas', 'Copetineros', 'Tortera', 'Jarras', 'Compoteras', 'Ensaladeras', 'Jarrones/Floreros', 'Borlas',
        'Accesorio de Mesa', 'Almohadones', 'Mantas', 'Manteles', 'Caminos', 'Decoración', 'Difusores / Aromas', 'Ceramica', 'Textil',
        'Platos', 'Combo', 'Frascos', 'Té y Accesorios', 'Jardín', 'Contenedores', 'Aromatizador', 'Difusores', 'Jarritos Con Sorbete',
        'Pillow', 'Alquimia', 'Otros'
    ],
    proveedor: [
        'ALLEGRA', 'BLANCO ROSARIO', 'ALQUIMIA', 'AMBER CANDLES', 'BLUME', 'BORLAS CHIC', 'BOTON', 'BRODERI', 'CURA TE ALMA', 'ELSATA',
        'JUNKO SRL', 'LUMME', 'ORAKKE', 'PAQUE & COCO', 'PETRIS SRL', 'LA CALA'
    ]
};

const LARGO = 60;
export const limpiar = (nombre: unknown) => (typeof nombre === 'string' ? nombre : '').trim().replace(/\s+/g, ' ');
export const claveDe = (nombre: unknown) => limpiar(nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().slice(0, LARGO);

interface Uso {
    /** Como está escrito en la mayoría de los productos */
    nombre: string;
    activos: number;
    ids: number[];
}

/** Qué productos usan cada nombre, sin distinguir mayúsculas, acentos ni espacios de más */
export async function usos(em: EntityManager, tipo: TipoClasificacion): Promise<Map<string, Uso>> {
    const productos = await em.find(Producto, {}, { fields: ['id', 'activo', tipo] as any, disableIdentityMap: true });
    const veces = new Map<string, number>();
    const mapa = new Map<string, Uso>();
    for (const p of productos) {
        const nombre = limpiar(p[tipo]);
        const clave = claveDe(nombre);
        if (!clave) continue;
        const uso = mapa.get(clave) ?? { nombre, activos: 0, ids: [] };
        uso.ids.push(p.id);
        if (p.activo) uso.activos++;
        veces.set(nombre, (veces.get(nombre) ?? 0) + 1);
        if (veces.get(nombre)! > (veces.get(uso.nombre) ?? 0)) uso.nombre = nombre;
        mapa.set(clave, uso);
    }
    return mapa;
}

/** Agrega a la lista lo que ya usan los productos activos y todavía no figura */
export async function completar(em: EntityManager, tipo: TipoClasificacion, mapa: Map<string, Uso>): Promise<void> {
    const actuales = await em.find(Clasificacion, { tipo });
    const estan = new Set(actuales.map((c) => c.clave));
    const faltan = new Map<string, string>();
    for (const [clave, uso] of mapa) if (uso.activos) faltan.set(clave, uso.nombre.slice(0, LARGO));
    if (!actuales.length) for (const n of INICIALES[tipo]) if (!faltan.has(claveDe(n))) faltan.set(claveDe(n), n);
    const nuevas = [...faltan].filter(([clave]) => !estan.has(clave)).map(([clave, nombre]) => ({ tipo, nombre, clave }));
    // "ignore": si dos pantallas lo piden a la vez, la segunda no falla
    if (nuevas.length) await em.upsertMany(Clasificacion, nuevas, { onConflictFields: ['tipo', 'clave'], onConflictAction: 'ignore' });
}

export async function listar(em: EntityManager, tipo: TipoClasificacion) {
    const mapa = await usos(em, tipo);
    await completar(em, tipo, mapa);
    const lista = await em.find(Clasificacion, { tipo }, { refresh: true });
    return lista
        .map(({ id, nombre, clave }) => ({ id, nombre, productos: mapa.get(clave)?.activos ?? 0 }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
}

/** Va directo a la base, sin pasar por el recálculo de precios. Devuelve cuántos productos activos cambiaron. */
export async function cambiarEnProductos(em: EntityManager, tipo: TipoClasificacion, clave: string, nombre: string): Promise<number> {
    const uso = (await usos(em, tipo)).get(clave);
    if (!uso) return 0;
    await em.nativeUpdate(Producto, { id: { $in: uso.ids } }, { [tipo]: nombre });
    return uso.activos;
}
