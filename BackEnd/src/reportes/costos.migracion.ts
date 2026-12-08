import { EntityManager } from '@mikro-orm/mysql';
import { orm } from '../shared/db/orm.js';

const COLUMNAS = {
    costo_unitario: 'decimal(10,2) null',
    costo_estimado: 'tinyint(1) not null default 0'
};

/**
 * Agrega las columnas de costo a detalle_venta. Va con SQL propio, antes de syncSchema, porque
 * ese paso ignora los errores: si faltara una columna no se podrían registrar ventas.
 * Solo agrega; se puede correr las veces que sea.
 */
export async function crearColumnasCosto() {
    const em = orm.em.fork() as EntityManager;
    const existentes = await em.execute(
        "select column_name as nombre from information_schema.columns where table_schema = database() and table_name = 'detalle_venta'"
    );
    if (existentes.length === 0) return; // Base nueva: la crea completa syncSchema

    for (const [columna, tipo] of Object.entries(COLUMNAS)) {
        if (existentes.some((c: any) => c.nombre === columna)) continue;
        await em.execute(`alter table detalle_venta add \`${columna}\` ${tipo}`);
    }
}

/**
 * Completa el costo de las ventas que no lo tienen guardado (las anteriores a este cambio).
 * El costo de aquel día no quedó registrado, así que se estima, en este orden:
 *   1. Cliente "Familia": se le vende al costo, entonces el costo es el precio cobrado.
 *   2. El producto no se modificó después de la venta: vale el costo que tiene hoy.
 *   3. El resto: se aplica al precio cobrado la proporción costo / precio que el producto tiene hoy.
 *
 * Los productos sin costo cargado quedan en 0 y se recalculan en el próximo arranque, si ya lo tienen.
 * Nunca toca un costo real ni el precio, la cantidad o el total de una venta.
 */
export async function completarCostos() {
    const em = orm.em.fork() as EntityManager;
    const resultado: any = await em.execute(
        `update detalle_venta d
            join venta v on v.id = d.venta_id
            join producto p on p.id = d.producto_id
            left join cliente c on c.id = v.cliente_id
         set d.costo_unitario = round(case
                when lower(c.tipo) = 'familia' and d.precio_unitario_historico > 0 then d.precio_unitario_historico
                when p.fecha_actualizacion <= date_add(v.fecha, interval 1 minute) then p.precio_costo
                else coalesce(
                    nullif(d.precio_unitario_historico, 0) * p.precio_costo / nullif(case v.metodo_pago
                        when 'EFECTIVO' then p.precio_efectivo
                        when 'TARJETA' then p.precio_tarjeta
                        else p.precio_tarjeta_local
                    end, 0),
                    p.precio_costo)
             end, 2),
             d.costo_estimado = 1
         where d.costo_unitario is null
            or (d.costo_estimado = 1 and d.costo_unitario = 0 and p.precio_costo > 0)`,
        [],
        'run'
    );
    if (resultado.affectedRows) console.log(`✅ Costo estimado completado en ${resultado.affectedRows} productos vendidos`);

    const sinCosto = await em.execute(
        `select p.id, p.nombre from producto p
         where p.precio_costo = 0 and exists (select 1 from detalle_venta d where d.producto_id = p.id) order by p.nombre`
    );
    if (sinCosto.length) {
        console.warn(`⚠️ ${sinCosto.length} productos vendidos no tienen costo cargado: su ganancia figura como el 100% del precio.`);
        console.warn(sinCosto.slice(0, 50).map((p: any) => `   #${p.id} ${p.nombre}`).join('\n'));
    }
}
