import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { agrupar, categoriasDe, Fila, Opcion, Producto, rangosDePrecio } from '../utils/tienda';
import { ProductoService } from './producto.service';

/** Catálogo público. Se pide una vez y lo usan el inicio, el catálogo, la ficha y el carrito. */
@Injectable({ providedIn: 'root' })
export class TiendaService {
  private api = inject(ProductoService);

  readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  readonly productos = signal<Producto[]>([]);
  readonly categorias = computed(() => categoriasDe(this.productos()));
  readonly rangos = computed(() => rangosDePrecio(this.productos()));

  private porOpcion = computed(() => {
    const m = new Map<number, { producto: Producto; opcion: Opcion }>();
    for (const producto of this.productos()) for (const opcion of producto.opciones) m.set(opcion.id, { producto, opcion });
    return m;
  });

  async cargar(): Promise<void> {
    if (this.estado() === 'error') this.estado.set('cargando');
    try {
      const res = (await firstValueFrom(this.api.getPublicCatalog())) as Fila[] | { data: Fila[] };
      this.productos.set(agrupar(Array.isArray(res) ? res : res.data));
      this.estado.set('listo');
    } catch {
      // Si ya había productos en pantalla se dejan: es mejor que un catálogo vacío
      if (this.estado() !== 'listo') this.estado.set('error');
    }
  }

  opcion(id: number): { producto: Producto; opcion: Opcion } | undefined {
    return this.porOpcion().get(id);
  }

  /** Acepta el id de cualquiera de sus tamaños: los links viejos siguen andando */
  producto(id: string | number): Producto | undefined {
    return this.opcion(Number(id))?.producto;
  }
}
