import { Component, computed, inject, OnDestroy } from '@angular/core';
import { CarritoService } from '../../services/carrito.service';
import { ConsultaService } from '../../services/consulta.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { LineaCarrito } from '../../utils/mensajes';
import { Cantidad } from './cantidad';
import { FotoDirective } from './foto.directive';
import { Modal } from './modal';
import { PesosPipe } from './pesos.pipe';

@Component({
  selector: 'app-carrito-panel',
  imports: [Modal, Cantidad, FotoDirective, PesosPipe],
  templateUrl: './carrito-panel.html',
})
export class CarritoPanel implements OnDestroy {
  protected carrito = inject(CarritoService);
  protected panel = inject(PanelService);
  protected consulta = inject(ConsultaService);
  protected tienda = inject(TiendaService);

  protected faltantes = computed(() =>
    this.carrito
      .faltantes()
      .map((f) => f.producto.nombre.trim())
      .join(', '),
  );

  protected ruta = (l: LineaCarrito): string => `/producto/${l.producto.id}?opcion=${l.opcion.id}`;

  protected texto(campo: 'nombre' | 'nota', e: Event): void {
    this.carrito.cambiarDatos({ [campo]: (e.target as HTMLInputElement).value });
  }

  ngOnDestroy(): void {
    this.carrito.olvidarQuitado();
  }
}
