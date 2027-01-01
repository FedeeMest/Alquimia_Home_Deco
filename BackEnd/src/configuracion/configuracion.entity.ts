import { Entity, Property, PrimaryKey } from "@mikro-orm/core";

export interface Mensajes {
    uno: string;
    varios: string;
    agotado: string;
    general: string;
    busqueda: string;
    precio: boolean;
    link: boolean;
}

@Entity()
export class Configuracion {
    @PrimaryKey()
    id!: number;

    // Ya NO usamos valores por defecto fijos, los gestionará la base de datos
    @Property({ type: 'decimal', precision: 5, scale: 2 })
    porcentaje_efectivo!: number;

    @Property({ type: 'decimal', precision: 5, scale: 2 })
    porcentaje_tarjeta!: number;

    @Property({ type: 'decimal', precision: 5, scale: 2 })
    porcentaje_local!: number;

    // Textos de WhatsApp que armó el local. Vacío: la tienda usa los originales
    @Property({ type: 'json', columnType: 'text', nullable: true })
    mensajes?: Mensajes | null;
}