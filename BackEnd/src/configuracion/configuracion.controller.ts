import { fotoPrecios, resumenSimulacion } from '../productos/producto.controller.js';
import { Request, Response } from 'express';
import { wrap } from '@mikro-orm/core';
import { orm } from '../shared/db/orm.js';
import { Configuracion, Mensajes } from './configuracion.entity.js';
import { Producto } from '../productos/producto.entity.js';

const em = orm.em;

const TEXTOS = ['uno', 'varios', 'agotado', 'general', 'busqueda'] as const;
const LARGO_MAXIMO = 600;

async function buscarOCrear(emFork: typeof em): Promise<Configuracion> {
    let config = await emFork.findOne(Configuracion, { id: 1 });

    // Si es la primera vez que se ejecuta el sistema, creamos la config inicial
    if (!config) {
        config = emFork.create(Configuracion, {
            id: 1,
            porcentaje_efectivo: 10, // Valor inicial por defecto
            porcentaje_tarjeta: 15,
            porcentaje_local: 6
        });
        await emFork.persistAndFlush(config);
    }
    return config;
}

async function obtener(req: Request, res: Response) {
    try {
        const { mensajes: _, ...porcentajes } = wrap(await buscarOCrear(em.fork())).toObject();
        return res.json(porcentajes);
    } catch (error) {
        return res.status(500).json({ message: 'Error al obtener configuración' });
    }
}

async function guardar(req: Request, res: Response) {
    try {
        const emFork = em.fork();
        const config = await emFork.findOneOrFail(Configuracion, { id: 1 });
        
        // Solo los porcentajes: los mensajes se guardan aparte
        const { porcentaje_efectivo, porcentaje_tarjeta, porcentaje_local } = req.body;
        emFork.assign(config, { porcentaje_efectivo, porcentaje_tarjeta, porcentaje_local }, { ignoreUndefined: true });
        await emFork.flush();
        
        return res.json({ message: 'Configuración guardada', data: config });
    } catch (error) {
        return res.status(500).json({ message: 'Error al guardar configuración' });
    }
}

// PÚBLICO: la tienda arma con esto los mensajes de WhatsApp. No devuelve los porcentajes.
async function obtenerMensajes(req: Request, res: Response) {
    try {
        const config = await em.fork().findOne(Configuracion, { id: 1 });
        return res.json(config?.mensajes ?? {});
    } catch (error) {
        return res.status(500).json({ message: 'Error al obtener los mensajes' });
    }
}

async function guardarMensajes(req: Request, res: Response) {
    try {
        const body = req.body ?? {};
        if (TEXTOS.some((t) => typeof body[t] !== 'string' || body[t].length > LARGO_MAXIMO)) {
            return res.status(400).json({ message: `Cada mensaje puede tener hasta ${LARGO_MAXIMO} letras.` });
        }
        const mensajes = {
            ...Object.fromEntries(TEXTOS.map((t) => [t, body[t].trim()])),
            precio: body.precio === true,
            link: body.link === true,
        } as Mensajes;

        const emFork = em.fork();
        const config = await buscarOCrear(emFork);
        config.mensajes = mensajes;
        await emFork.flush();
        return res.json(mensajes);
    } catch (error) {
        console.error('Error guardando mensajes:', error);
        return res.status(500).json({ message: 'Error al guardar los mensajes' });
    }
}

// Lógica crítica: Actualizar productos existentes y RECALCULAR precios
async function aplicarMasivo(req: Request, res: Response) {
    try {
        const emFork = em.fork();
        const config = await emFork.findOne(Configuracion, { id: 1 });
        if (!config) return res.status(404).json({ message: 'No hay configuración' });

        const productos = await emFork.find(Producto, {}); 
        const antes = fotoPrecios(productos);

        let contador = 0;
        for (const p of productos) {
            // Sobreescribimos con los valores globales
            p.ajuste_efectivo_valor = config.porcentaje_efectivo;
            p.ajuste_tarjeta_valor = config.porcentaje_tarjeta;
            p.ajuste_tarjeta_local_valor = config.porcentaje_local;
            
            // Forzamos el recálculo matemático
            await p.calcularPrecios(); 
            contador++;
        }

        if (req.query.simular === '1') {
            const resumen = resumenSimulacion(productos, antes);
            emFork.clear(); // no se guarda nada
            return res.json(resumen);
        }

        await emFork.flush();
        return res.json({ message: `Se actualizaron y recalcularon ${contador} productos.` });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Error en actualización masiva' });
    }
}

export { obtener, guardar, obtenerMensajes, guardarMensajes, aplicarMasivo };