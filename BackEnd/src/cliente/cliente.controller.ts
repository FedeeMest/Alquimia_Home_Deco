import { wrap } from '@mikro-orm/core';
import { Request, Response } from 'express';
import { orm } from '../shared/db/orm.js';
import { Cliente } from './cliente.entity.js';
import { filtroBusqueda } from '../shared/utils/busqueda.js';

export const findAll = async (req: Request, res: Response) => {
    try {
        const em = orm.em.fork();

        // 1. Extraemos los parámetros que envía el frontend
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const tipo = req.query.tipo as string || '';
        const orden = req.query.orden as string || 'nombre_asc';

        // 2. Armamos la consulta base (asumiendo que tenés la columna 'activo')
        const where: any = { activo: true };

        // 3. Si hay un término de búsqueda, lo aplicamos a varios campos
        const busqueda = filtroBusqueda(req.query.search, ['nombre', 'cuit', 'telefono', 'email'], {
            camposNumericos: ['cuit', 'telefono']
        });
        if (busqueda) where.$and = [busqueda];

        if (tipo) {
            where.tipo = tipo;
        }

        // Lógica de Ordenamiento
        let orderBy: any = { nombre: 'ASC' };
        if (orden === 'nombre_desc') orderBy = { nombre: 'DESC' };
        if (orden === 'recientes') orderBy = { id: 'DESC' };

        // 4. Usamos findAndCount para obtener los clientes paginados y el total real
        const [clientes, totalItems] = await em.findAndCount(Cliente, where, {
            orderBy,
            limit: limit,
            offset: (page - 1) * limit
        });

        // 5. Saldo pendiente (ventas fiadas sin cobrar) de los clientes de esta página
        const saldos = new Map<number, { saldo: number; ventas: number }>();
        const ids = clientes.map(c => c.id).filter(Boolean);
        if (ids.length) {
            const filas: any[] = await em.getConnection().execute(
                `select cliente_id, sum(total) as saldo, count(*) as ventas from venta
                 where estado = 'PENDIENTE' and cliente_id in (${ids.map(() => '?').join(',')})
                 group by cliente_id`, ids);
            for (const f of filas) saldos.set(Number(f.cliente_id), { saldo: Number(f.saldo) || 0, ventas: Number(f.ventas) || 0 });
        }
        const data = clientes.map(c => {
            const s = saldos.get(c.id!);
            return { ...wrap(c).toObject(), saldo_pendiente: s?.saldo ?? 0, ventas_pendientes: s?.ventas ?? 0 };
        });

        // 6. Devolvemos la data + la metadata exacta que espera el frontend
        res.status(200).json({ 
            data,
            meta: {
                total: totalItems,
                page: page,
                limit: limit,
                totalPages: Math.ceil(totalItems / limit) || 1
            }
        });
    } catch (error: any) {
        console.error(error);
        res.status(500).json({ message: error.message });
    }
};

export const findOne = async (req: Request, res: Response) => {
    try {
        const em = orm.em.fork();
        const cliente = await em.findOneOrFail(Cliente, { id: Number(req.params.id) });
        res.status(200).json({ data: cliente });
    } catch (error: any) {
        res.status(404).json({ message: 'Cliente no encontrado' });
    }
};

export const create = async (req: Request, res: Response) => {
    try {
        const em = orm.em.fork();
        const nombre = (req.body.nombre || '').trim();

        if (!nombre) {
            return res.status(400).json({ message: 'El nombre es obligatorio' });
        }

        const existente = await em.findOne(Cliente, {
            activo: true,
            nombre: { $like: nombre }
        });

        if (existente) {
            return res.status(409).json({ message: `Ya existe un cliente registrado con el nombre "${nombre}"` });
        }

        const cliente = em.create(Cliente, { ...req.body, nombre });
        await em.flush();
        res.status(201).json({ message: 'Cliente creado con éxito', data: cliente });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const update = async (req: Request, res: Response) => {
    try {
        const em = orm.em.fork();
        const cliente = await em.findOneOrFail(Cliente, { id: Number(req.params.id) });
        em.assign(cliente, req.body);
        await em.flush();
        res.status(200).json({ message: 'Cliente actualizado', data: cliente });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

// NUEVO: Función para eliminar (Soft Delete)
export const remove = async (req: Request, res: Response) => {
    try {
        const em = orm.em.fork();
        const cliente = await em.findOneOrFail(Cliente, { id: Number(req.params.id) });
        
        // Hacemos Soft Delete (cambiamos a activo: false). 
        // Si querés borrarlo definitivo, cambiá la línea de abajo por: await em.removeAndFlush(cliente);
        cliente.activo = false; 
        await em.flush();
        
        res.status(200).json({ message: 'Cliente eliminado con éxito' });
    } catch (error: any) {
        res.status(500).json({ message: 'Error al eliminar el cliente' });
    }
};
// import { Request, Response } from 'express';
// import { orm } from '../shared/db/orm.js';
// import { Cliente } from './cliente.entity.js';

// export const findAll = async (req: Request, res: Response) => {
//     try {
//         const em = orm.em.fork();
//         // Traemos todos los clientes activos ordenados alfabéticamente
//         const clientes = await em.find(Cliente, { activo: true }, { orderBy: { nombre: 'ASC' } });
//         res.status(200).json({ data: clientes });
//     } catch (error: any) {
//         res.status(500).json({ message: error.message });
//     }
// };

// export const findOne = async (req: Request, res: Response) => {
//     try {
//         const em = orm.em.fork();
//         const cliente = await em.findOneOrFail(Cliente, { id: Number(req.params.id) });
//         res.status(200).json({ data: cliente });
//     } catch (error: any) {
//         res.status(404).json({ message: 'Cliente no encontrado' });
//     }
// };

// export const create = async (req: Request, res: Response) => {
//     try {
//         const em = orm.em.fork();
//         const cliente = em.create(Cliente, req.body);
//         await em.flush();
//         res.status(201).json({ message: 'Cliente creado con éxito', data: cliente });
//     } catch (error: any) {
//         res.status(500).json({ message: error.message });
//     }
// };

// export const update = async (req: Request, res: Response) => {
//     try {
//         const em = orm.em.fork();
//         const cliente = await em.findOneOrFail(Cliente, { id: Number(req.params.id) });
//         em.assign(cliente, req.body);
//         await em.flush();
//         res.status(200).json({ message: 'Cliente actualizado', data: cliente });
//     } catch (error: any) {
//         res.status(500).json({ message: error.message });
//     }
// };