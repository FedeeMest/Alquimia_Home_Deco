import { EntityManager } from '@mikro-orm/mysql';
import { orm } from '../shared/db/orm.js';

/**
 * Vistas de solo lectura para Power BI. No guardan datos: muestran los de siempre, ordenados.
 * No incluyen teléfonos, emails, CUIT ni direcciones de clientes.
 * Power BI las lee a través de /api/powerbi (ver powerbi.routes.ts).
 */
function definirVistas(): Record<string, string> {
    // Las fechas se guardan en la hora del servidor (en Railway, UTC). Argentina es UTC-3.
    const minutos = new Date().getTimezoneOffset() - 180;
    const enArgentina = (columna: string) => `date_add(${columna}, interval ${minutos} minute)`;
    const oSinDato = (columna: string, texto: string) => `coalesce(nullif(trim(${columna}), ''), '${texto}')`;

    return {
        // Una fila por venta. Las anuladas no están; para facturación hay que usar estado = COBRADA
        pbi_ventas: `
            select v.id as venta_id, date(${enArgentina('v.fecha')}) as fecha, hour(${enArgentina('v.fecha')}) as hora,
                   v.estado, v.metodo_pago, v.cuotas, ${oSinDato('v.usuario_vendedor', 'Sin vendedor')} as vendedor,
                   coalesce(v.cliente_id, 0) as cliente_id, v.total
            from venta v where v.estado <> 'ANULADA'`,

        // Una fila por producto vendido
        pbi_ventas_detalle: `
            select d.id as detalle_id, d.venta_id, d.producto_id, d.cantidad,
                   d.precio_unitario_historico as precio_unitario, d.subtotal as facturado,
                   coalesce(d.costo_unitario, p.precio_costo) as costo_unitario,
                   coalesce(d.costo_unitario, p.precio_costo) * d.cantidad as costo,
                   d.subtotal - coalesce(d.costo_unitario, p.precio_costo) * d.cantidad as ganancia,
                   case when d.costo_estimado = 1 or d.costo_unitario is null then 'Estimado' else 'Real' end as tipo_costo
            from detalle_venta d join venta v on v.id = d.venta_id join producto p on p.id = d.producto_id where v.estado <> 'ANULADA'`,

        // Todos los productos, también los eliminados: pueden tener ventas
        pbi_productos: `
            select p.id as producto_id, coalesce(nullif(p.codigo_barra, ''), p.codigo_proveedor) as codigo, p.nombre,
                   ${oSinDato('p.categoria', 'Sin categoría')} as categoria, ${oSinDato('p.proveedor', 'Sin proveedor')} as proveedor,
                   ${oSinDato('p.tamano', 'Sin tamaño')} as tamano,
                   case when p.activo = 1 then 'Activo' else 'Eliminado' end as situacion,
                   case when p.publicarEnWeb_ = 1 then 'Sí' else 'No' end as publicado_en_web,
                   p.precio_costo, p.precio_efectivo, p.precio_tarjeta, p.precio_tarjeta_local,
                   p.stock, p.stock_minimo, p.stock_camion, p.stock * p.precio_costo as stock_a_costo
            from producto p`,

        // El cliente 0 es "Consumidor final": ventas sin cliente asignado
        pbi_clientes: `
            select c.id as cliente_id, c.nombre, c.tipo from cliente c
            union all select 0, 'Consumidor final', 'Sin cliente'`,

        pbi_cierres: `
            select c.id as cierre_id, date(${enArgentina('c.fecha_cierre')}) as fecha, c.usuario_responsable as responsable,
                   c.sistema_efectivo, c.sistema_tarjeta, c.sistema_otros, c.real_efectivo, c.real_tarjeta, c.diferencia
            from cierre_caja c`,

        // Actividad del catálogo público: vista, carrito o whatsapp
        pbi_catalogo_web: `
            select e.id as evento_id, e.producto_id, e.tipo, date(${enArgentina('e.fecha')}) as fecha, hour(${enArgentina('e.fecha')}) as hora
            from evento_producto e`
    };
}

export async function crearVistas() {
    const em = orm.em.fork() as EntityManager;
    const columnaWeb = orm.getMetadata().get('Producto').properties['publicarEnWeb'].fieldNames[0];
    for (const [nombre, consulta] of Object.entries(definirVistas())) {
        await em.execute(`create or replace view \`${nombre}\` as ${consulta.replace('publicarEnWeb_', columnaWeb)}`);
    }
    console.log('✅ Vistas para Power BI listas');
}
