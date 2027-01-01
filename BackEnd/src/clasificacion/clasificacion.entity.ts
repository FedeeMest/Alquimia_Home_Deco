import { Entity, PrimaryKey, Property, Unique } from '@mikro-orm/core';

/** Los dos campos del producto que se eligen de una lista. El nombre es el mismo que en Producto. */
export type TipoClasificacion = 'categoria' | 'proveedor';

/**
 * Las categorías y proveedores que se ofrecen al cargar un producto.
 * Cada producto sigue guardando el nombre como texto: de ahí lo leen los filtros, los reportes y Power BI.
 */
@Entity()
@Unique({ properties: ['tipo', 'clave'] })
export class Clasificacion {
    @PrimaryKey()
    id!: number;

    @Property({ length: 20 })
    tipo!: TipoClasificacion;

    @Property({ length: 60 })
    nombre!: string;

    /** El nombre sin mayúsculas ni acentos: evita que "Cerámica" y "CERAMICA" estén dos veces */
    @Property({ length: 60 })
    clave!: string;
}
