import { Router } from 'express';
import { crear, eliminar, obtener, renombrar } from './clasificacion.controller.js';
import { authMiddleware } from '../shared/middleware/auth.middleware.js';

export const clasificacionRouter = Router();

clasificacionRouter.use(authMiddleware);

// :tipo es "categorias" o "proveedores"
clasificacionRouter.get('/:tipo', obtener);
clasificacionRouter.post('/:tipo', crear);
clasificacionRouter.put('/:tipo/:id', renombrar);
clasificacionRouter.delete('/:tipo/:id', eliminar);
