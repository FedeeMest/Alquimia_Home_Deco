import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { DatosPedido, LineaCarrito, totales } from '../utils/mensajes';
import { Fila, Opcion } from '../utils/tienda';
import { EventoService } from './evento.service';
import { TiendaService } from './tienda.service';

interface Item {
  producto: Fila;
  cantidad: number;
}

const CLAVE = 'alquimia_carrito';

/** localStorage puede fallar (modo privado, sin espacio): el carrito tiene que andar igual. */
function leer(): Item[] {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((i) => i?.producto?.id && i.cantidad > 0) : [];
  } catch {
    return [];
  }
}

/** Carrito del visitante. No es una compra: termina en un mensaje de WhatsApp. */
@Injectable({ providedIn: 'root' })
export class CarritoService {
  private tienda = inject(TiendaService);
  private eventos = inject(EventoService);

  private items = signal<Item[]>(leer());
  private quitado = signal<{ nombre: string; antes: Item[] } | null>(null);

  readonly datos = signal<DatosPedido>({ nombre: '', nota: '' });

  /** Con el precio y el stock de hoy, no los del día en que se agregó */
  readonly lineas = computed<LineaCarrito[]>(() =>
    this.items().flatMap(({ producto: fila, cantidad }) => {
      const actual = this.tienda.opcion(fila.id);
      if (!actual?.opcion.stock) return [];
      return [{ ...actual, cantidad: Math.min(cantidad, actual.opcion.stock), recortada: cantidad > actual.opcion.stock }];
    }),
  );
  /** Lo que estaba en el carrito y se agotó o se dejó de vender */
  readonly faltantes = computed(() =>
    this.tienda.estado() === 'listo' ? this.items().filter((i) => !this.tienda.opcion(i.producto.id)?.opcion.stock) : [],
  );
  readonly cantidad = computed(() => this.lineas().reduce((s, l) => s + l.cantidad, 0));
  readonly total = computed(() => totales(this.lineas()));
  readonly ultimoQuitado = computed(() => this.quitado()?.nombre ?? '');

  constructor() {
    effect(() => {
      const items = this.items();
      try {
        localStorage.setItem(CLAVE, JSON.stringify(items));
      } catch {
        // Sin espacio o en modo privado: sigue en memoria
      }
    });
  }

  cantidadDe(opcionId: number): number {
    return this.lineas().find((l) => l.opcion.id === opcionId)?.cantidad ?? 0;
  }

  cantidadDeProducto(productoId: number): number {
    return this.lineas()
      .filter((l) => l.producto.id === productoId)
      .reduce((s, l) => s + l.cantidad, 0);
  }

  agregar(o: Opcion, cantidad = 1): void {
    const tiene = this.cantidadDe(o.id);
    const nueva = Math.min(o.stock, tiene + cantidad);
    if (nueva <= tiene) return;
    this.quitado.set(null);
    this.poner(o, nueva);
    // Una vez por producto: tocar "+" varias veces no lo hace más popular
    if (!tiene) this.eventos.registrar(o.id, 'carrito');
  }

  restar(o: Opcion): void {
    const tiene = this.cantidadDe(o.id);
    if (tiene > 1) this.poner(o, tiene - 1);
    else this.quitar(o);
  }

  quitar(o: Opcion): void {
    const antes = this.items();
    this.items.set(antes.filter((i) => i.producto.id !== o.id));
    this.quitado.set({ nombre: o.fila.nombre.trim(), antes });
  }

  deshacer(): void {
    const q = this.quitado();
    if (q) this.items.set(q.antes);
    this.quitado.set(null);
  }

  olvidarQuitado(): void {
    this.quitado.set(null);
  }

  quitarFaltantes(): void {
    const faltan = new Set(this.faltantes());
    this.items.update((items) => items.filter((i) => !faltan.has(i)));
  }

  cambiarDatos(d: Partial<DatosPedido>): void {
    this.datos.update((actual) => ({ ...actual, ...d }));
  }

  private poner(o: Opcion, cantidad: number): void {
    const item = { producto: o.fila, cantidad };
    this.items.update((items) =>
      items.some((i) => i.producto.id === o.id) ? items.map((i) => (i.producto.id === o.id ? item : i)) : [...items, item],
    );
  }
}
