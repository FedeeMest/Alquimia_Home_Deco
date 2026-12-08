import { timingSafeEqual, createHash } from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { EntityManager } from '@mikro-orm/mysql';
import { orm } from '../shared/db/orm.js';

const USUARIO = 'powerbi';
const LARGO_MINIMO = 32;

// Lo único que se puede pedir desde afuera. El nombre que llega nunca se usa para armar el SQL.
const CONSULTAS: Record<string, string> = {
    ventas: "select venta_id, date_format(fecha, '%Y-%m-%d') as fecha, hora, estado, metodo_pago, cuotas, vendedor, cliente_id, total from pbi_ventas",
    detalle: 'select * from pbi_ventas_detalle',
    productos: 'select * from pbi_productos',
    clientes: 'select * from pbi_clientes',
    cierres: "select cierre_id, date_format(fecha, '%Y-%m-%d') as fecha, responsable, sistema_efectivo, sistema_tarjeta, sistema_otros, real_efectivo, real_tarjeta, diferencia from pbi_cierres",
    catalogo: "select evento_id, producto_id, tipo, date_format(fecha, '%Y-%m-%d') as fecha, hora from pbi_catalogo_web"
};

const huella = (texto: string) => createHash('sha256').update(texto).digest();

/** Usuario "powerbi" y la clave de la variable POWERBI_CLAVE. No sirve para entrar a la app. */
function validarClave(req: Request, res: Response, next: NextFunction) {
    const clave = process.env.POWERBI_CLAVE?.trim() || '';
    if (clave.length < LARGO_MINIMO) {
        return res.status(503).json({ message: `Power BI no está habilitado: falta POWERBI_CLAVE (mínimo ${LARGO_MINIMO} caracteres).` });
    }
    const [tipo, valor] = (req.headers.authorization || '').split(' ');
    const recibido = tipo?.toLowerCase() === 'basic' ? Buffer.from(valor || '', 'base64').toString('utf8') : '';
    if (!timingSafeEqual(huella(recibido), huella(`${USUARIO}:${clave}`))) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Power BI"');
        return res.status(401).json({ message: 'Usuario o clave incorrectos' });
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
}

export const powerbiRouter = Router();

powerbiRouter.use(validarClave);

// Power BI prueba esta dirección al guardar las credenciales
powerbiRouter.get('/', (_req, res) => res.json({ tablas: Object.keys(CONSULTAS) }));

powerbiRouter.get('/:tabla', async (req, res) => {
    const consulta = Object.keys(CONSULTAS).includes(req.params.tabla) ? CONSULTAS[req.params.tabla] : undefined;
    if (!consulta) return res.status(404).json({ message: 'Esa tabla no existe' });
    try {
        return res.json(await (orm.em.fork() as EntityManager).execute(consulta));
    } catch (error) {
        console.error('Error en Power BI:', error);
        return res.status(500).json({ message: 'Error interno' });
    }
});
