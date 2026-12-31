import { computed, inject, Injectable, signal } from '@angular/core';
import { enlaceWhatsApp } from '../utils/contacto';
import { mensajeBusqueda, mensajeGeneral, mensajePedido, mensajeProducto } from '../utils/mensajes';
import { Opcion, Producto } from '../utils/tienda';
import { CarritoService } from './carrito.service';
import { EventoService } from './evento.service';
import { FiltrosService } from './filtros.service';
import { PanelService } from './panel.service';

type Consulta = { tipo: 'pedido' | 'general' | 'busqueda' } | { tipo: 'producto'; producto: Producto; opcion: Opcion | null };

/** Arma el mensaje de WhatsApp y lo muestra antes de enviarlo. */
@Injectable({ providedIn: 'root' })
export class ConsultaService {
  private panel = inject(PanelService);
  private carrito = inject(CarritoService);
  private filtros = inject(FiltrosService);
  private eventos = inject(EventoService);

  private actual = signal<Consulta>({ tipo: 'general' });

  readonly mensaje = computed(() => {
    const c = this.actual();
    switch (c.tipo) {
      case 'pedido':
        return mensajePedido(this.carrito.lineas(), this.carrito.datos());
      case 'producto':
        return mensajeProducto(c.producto, c.opcion);
      case 'busqueda':
        return mensajeBusqueda(this.filtros.filtros().q);
      default:
        return mensajeGeneral();
    }
  });
  readonly enlace = computed(() => enlaceWhatsApp(this.mensaje()));

  preparar(c: Consulta): void {
    this.actual.set(c);
    this.panel.abrir('mensaje');
  }

  registrarEnvio(): void {
    const c = this.actual();
    const ids = c.tipo === 'pedido' ? this.carrito.lineas().map((l) => l.opcion.id) : c.tipo === 'producto' ? [(c.opcion ?? c.producto).id] : [];
    for (const id of ids) this.eventos.registrar(id, 'whatsapp');
  }
}
