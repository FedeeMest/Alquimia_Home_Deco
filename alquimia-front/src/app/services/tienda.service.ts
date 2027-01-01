import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { completar, Mensajes } from '../utils/mensajes';
import { agrupar, categoriasDe, Fila, Opcion, Producto, rangosDePrecio } from '../utils/tienda';
import { ConfiguracionService } from './configuracion.service';
import { ProductoService } from './producto.service';

/** Catálogo público. Se pide una vez y lo usan el inicio, el catálogo, la ficha y la consulta. */
@Injectable({ providedIn: 'root' })
export class TiendaService {
  private api = inject(ProductoService);
  private configuracion = inject(ConfiguracionService);

  readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  readonly productos = signal<Producto[]>([]);
  readonly mensajes = signal<Mensajes>(completar(null));
  readonly categorias = computed(() => categoriasDe(this.productos()));
  readonly rangos = computed(() => rangosDePrecio(this.productos()));

  private porOpcion = computed(() => {
    const m = new Map<number, { producto: Producto; opcion: Opcion }>();
    for (const producto of this.productos()) for (const opcion of producto.opciones) m.set(opcion.id, { producto, opcion });
    return m;
  });

  async cargar(): Promise<void> {
    // Si falla quedan los textos originales: nunca frena al catálogo
    this.configuracion.obtenerMensajes().subscribe({ next: (m) => this.mensajes.set(completar(m)), error: () => undefined });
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
