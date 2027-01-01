import { Request, Response } from 'express';
import { orm } from '../shared/db/orm.js';
import { Clasificacion, TipoClasificacion } from './clasificacion.entity.js';
import { cambiarEnProductos, claveDe, limpiar, listar, usos } from './clasificacion.service.js';

const TIPOS: Record<string, TipoClasificacion> = { categorias: 'categoria', proveedores: 'proveedor' };
const LA_LISTA = { categoria: 'la lista de categorías', proveedor: 'la lista de proveedores' };

class Rechazo extends Error {
    constructor(public estado: number, mensaje: string) { super(mensaje); }
}

/** Resuelve el tipo de la dirección y traduce los errores a un mensaje que se pueda mostrar */
const ruta = (accion: (tipo: TipoClasificacion, req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
    try {
        const tipo = TIPOS[req.params.tipo];
        if (!tipo) throw new Rechazo(404, 'Esa lista no existe.');
        return res.json(await accion(tipo, req));
    } catch (error) {
        if (error instanceof Rechazo) return res.status(error.estado).json({ message: error.message });
        console.error('Error en clasificaciones:', error);
        return res.status(500).json({ message: 'No se pudo guardar. Probá de nuevo.' });
    }
};

function nombreValido(nombre: unknown): string {
    const limpio = limpiar(nombre);
    if (!limpio) throw new Rechazo(400, 'Escribí un nombre.');
    if (limpio.length > 60) throw new Rechazo(400, 'El nombre puede tener hasta 60 letras.');
    return limpio;
}

export const obtener = ruta((tipo) => listar(orm.em.fork(), tipo));

export const crear = ruta(async (tipo, req) => {
    const em = orm.em.fork();
    const nombre = nombreValido(req.body?.nombre);
    const clave = claveDe(nombre);
    const repetida = await em.findOne(Clasificacion, { tipo, clave });
    if (repetida) throw new Rechazo(409, `"${repetida.nombre}" ya está en ${LA_LISTA[tipo]}.`);
    const nueva = em.create(Clasificacion, { tipo, nombre, clave });
    await em.flush();
    return { id: nueva.id, nombre, productos: 0 };
});

export const renombrar = ruta((tipo, req) => orm.em.fork().transactional(async (em) => {
    const nombre = nombreValido(req.body?.nombre);
    const clave = claveDe(nombre);
    const actual = await em.findOne(Clasificacion, { tipo, id: Number(req.params.id) || 0 });
    if (!actual) throw new Rechazo(404, 'Ya no existe. Actualizá la página.');
    const repetida = await em.findOne(Clasificacion, { tipo, clave, id: { $ne: actual.id } });
    if (repetida) throw new Rechazo(409, `Ya existe "${repetida.nombre}". Para juntarlas, eliminá esta y pasá sus productos a la otra.`);
    const productos = await cambiarEnProductos(em, tipo, actual.clave, nombre);
    em.assign(actual, { nombre, clave });
    await em.flush();
    return { productos };
}));

/** Si algún producto la usa, hay que decir a cuál pasarlos: ninguno puede quedar sin categoría ni proveedor */
export const eliminar = ruta((tipo, req) => orm.em.fork().transactional(async (em) => {
    const actual = await em.findOne(Clasificacion, { tipo, id: Number(req.params.id) || 0 });
    if (!actual) throw new Rechazo(404, 'Ya no existe. Actualizá la página.');
    let productos = 0;
    if (req.query.pasarA) {
        const destino = await em.findOne(Clasificacion, { tipo, id: Number(req.query.pasarA) || 0 });
        if (!destino || destino.id === actual.id) throw new Rechazo(400, 'Elegí a dónde pasar los productos.');
        productos = await cambiarEnProductos(em, tipo, actual.clave, destino.nombre);
    } else {
        const enUso = (await usos(em, tipo)).get(actual.clave)?.activos ?? 0;
        const cuantos = enUso === 1 ? 'usa 1 producto' : `usan ${enUso} productos`;
        if (enUso) throw new Rechazo(409, `${tipo === 'proveedor' ? 'Lo' : 'La'} ${cuantos}. Elegí a dónde pasarlos.`);
    }
    await em.remove(actual).flush();
    return { productos };
}));
