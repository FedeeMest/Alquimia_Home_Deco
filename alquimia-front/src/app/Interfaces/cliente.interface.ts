export interface Cliente {
    id: number;
    nombre: string;
    telefono?: string;
    email?: string;
    tipo: string;
    notas?: string;
    activo: boolean;
    saldo_pendiente?: number;   // suma de ventas fiadas sin cobrar
    ventas_pendientes?: number;
}