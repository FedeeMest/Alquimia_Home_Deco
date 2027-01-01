import { Router } from 'express';
import { obtener, guardar, obtenerMensajes, guardarMensajes, aplicarMasivo } from './configuracion.controller.js';
import { authMiddleware } from '../shared/middleware/auth.middleware.js';

export const configuracionRouter = Router();

// Pública: la tienda la pide sin estar logueada
configuracionRouter.get('/mensajes', obtenerMensajes);

configuracionRouter.use(authMiddleware);

configuracionRouter.get('/', obtener);
configuracionRouter.put('/', guardar);
configuracionRouter.put('/mensajes', guardarMensajes);
configuracionRouter.post('/aplicar-todos', aplicarMasivo);