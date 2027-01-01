import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { enlaceWhatsApp } from '../utils/contacto';
import { aConsultado, mensajeBusqueda, mensajeProductos } from '../utils/mensajes';
import { Opcion, Producto } from '../utils/tienda';
import { EventoService } from './evento.service';
import { FiltrosService } from './filtros.service';
import { PanelService } from './panel.service';
import { TiendaService } from './tienda.service';

/** opcionId null: todavía no dijo qué tamaño */
interface Item {
  productoId: number;
  opcionId: number | null;
}

export interface Linea {
  clave: string;
  item: Item;
  producto: Producto;
  opcion: Opcion | null;
}

const CLAVE = 'alquimia_consulta';

/** Dura lo que dura la visita. Puede fallar (modo privado): la consulta tiene que andar igual. */
function leer(): Item[] {
  try {
    const guardado: unknown = JSON.parse(sessionStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((i) => i?.productoId) : [];
  } catch {
    return [];
  }
}

/** Los productos por los que pregunta el visitante y el mensaje de WhatsApp que sale de ahí. */
@Injectable({ providedIn: 'root' })
export class ConsultaService {
  private panel = inject(PanelService);
  private tienda = inject(TiendaService);
  private filtros = inject(FiltrosService);
  private eventos = inject(EventoService);

  private items = signal<Item[]>(leer());
  private quitado = signal<{ nombre: string; antes: Item[] } | null>(null);
  private enviada = signal(false);
  /** Lo que buscó y no encontró. Esa consulta va sola, sin los productos */
  private busqueda = signal<string | null>(null);

  /** Lo que se dejó de vender no aparece */
  private todas = computed<Linea[]>(() =>
    this.items().flatMap((item) => {
      const producto = this.tienda.producto(item.productoId);
      if (!producto) return [];
      const opcion = producto.opciones.find((o) => o.id === item.opcionId) ?? (producto.opciones.length === 1 ? producto.opciones[0] : null);
      return [{ clave: `${producto.id}|${opcion?.id ?? ''}`, item, producto, opcion }];
    }),
  );
  readonly lineas = computed(() => (this.busqueda() === null ? this.todas() : []));
  readonly cantidad = computed(() => (this.enviada() ? 0 : this.todas().length));
  readonly ultimoQuitado = computed(() => this.quitado()?.nombre ?? '');

  readonly mensaje = computed(() => {
    const m = this.tienda.mensajes();
    const q = this.busqueda();
    if (q !== null) return mensajeBusqueda(m, q);
    return mensajeProductos(
      m,
      this.todas().map((l) => aConsultado(l.producto, l.opcion, location.origin)),
    );
  });
  readonly enlace = computed(() => enlaceWhatsApp(this.mensaje()));

  constructor() {
    effect(() => {
      const items = this.enviada() ? [] : this.items();
      try {
        sessionStorage.setItem(CLAVE, JSON.stringify(items));
      } catch {
        // Sin espacio o en modo privado: sigue en memoria
      }
    });
  }

  tiene(productoId: number): boolean {
    return !this.enviada() && this.todas().some((l) => l.producto.id === productoId);
  }

  /** Suma el producto a la consulta y la muestra */
  consultar(producto: Producto, opcion: Opcion | null = null): void {
    this.terminar();
    this.sumar({ productoId: producto.id, opcionId: producto.opciones.length > 1 ? (opcion?.id ?? null) : null });
    this.panel.abrir('consulta');
  }

  /** Lo que ya eligió o, si no eligió nada, una consulta general */
  ver(): void {
    this.terminar();
    this.panel.abrir('consulta');
  }

  porBusqueda(): void {
    this.busqueda.set(this.filtros.filtros().q);
    this.panel.abrir('consulta');
  }

  elegirTamano(linea: Linea, opcionId: number | null): void {
    const nuevo = { ...linea.item, opcionId };
    const repetido = this.items().some((i) => i !== linea.item && i.productoId === nuevo.productoId && i.opcionId === opcionId);
    this.items.update((l) => (repetido ? l.filter((i) => i !== linea.item) : l.map((i) => (i === linea.item ? nuevo : i))));
  }

  quitar(linea: Linea): void {
    const antes = this.items();
    this.items.set(antes.filter((i) => i !== linea.item));
    this.quitado.set({ nombre: linea.producto.nombre, antes });
  }

  deshacer(): void {
    const q = this.quitado();
    if (q) this.items.set(q.antes);
    this.quitado.set(null);
  }

  registrarEnvio(): void {
    for (const l of this.lineas()) this.eventos.registrar((l.opcion ?? l.producto).id, 'whatsapp');
    if (this.busqueda() === null) this.enviada.set(true);
  }

  /** Al cerrar el panel. Si ya se mandó, la próxima consulta empieza de cero */
  terminar(): void {
    if (this.enviada()) this.items.set([]);
    this.enviada.set(false);
    this.quitado.set(null);
    this.busqueda.set(null);
  }

  private sumar(nuevo: Item): void {
    const mismos = this.items().filter((i) => i.productoId === nuevo.productoId);
    if (mismos.some((i) => i.opcionId === nuevo.opcionId) || (mismos.length && nuevo.opcionId === null)) return;
    // Lo había sumado sin tamaño y ahora lo eligió
    const sinTamano = mismos.find((i) => i.opcionId === null);
    this.items.update((l) => (sinTamano ? l.map((i) => (i === sinTamano ? nuevo : i)) : [...l, nuevo]));
  }
}
