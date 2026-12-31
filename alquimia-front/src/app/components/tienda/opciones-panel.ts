import { Component, inject, input } from '@angular/core';
import { CarritoService } from '../../services/carrito.service';
import { PanelService } from '../../services/panel.service';
import { Producto } from '../../utils/tienda';
import { Cantidad } from './cantidad';
import { FotoDirective } from './foto.directive';
import { Modal } from './modal';
import { PesosPipe } from './pesos.pipe';

@Component({
  selector: 'app-opciones-panel',
  imports: [Modal, Cantidad, FotoDirective, PesosPipe],
  template: `
    @let p = producto();
    <app-modal titulo="Elegí el tamaño" (cerrar)="panel.cerrar()">
      <div class="modal-cuerpo">
        <div class="linea suelta">
          <div class="foto">
            @if (p.fotos[0]; as f) {
              <img [appFoto]="f" [ancho]="160" alt="" />
            }
          </div>
          <div>
            <b>{{ p.nombre }}</b>
            <small>Tocá un tamaño para agregarlo a tu carrito.</small>
          </div>
        </div>
        <div class="opciones">
          @for (o of p.opciones; track o.id) {
            @if (carrito.cantidadDe(o.id); as n) {
              <div class="opcion-elegida">
                <span
                  ><b>{{ o.nombre }}</b
                  ><br /><small>{{ o.precio | pesos }}</small></span
                >
                <app-cantidad
                  class="chica"
                  [valor]="n"
                  [max]="o.stock"
                  (cambiar)="$event === 1 ? carrito.agregar(o) : carrito.restar(o)"
                />
              </div>
            } @else {
              <button type="button" [disabled]="!o.stock" (click)="carrito.agregar(o)">
                <span>{{ o.nombre }}{{ o.stock ? '' : ' (sin stock)' }}</span>
                <span class="precios">
                  {{ o.precio | pesos }}
                  @if (o.efectivo < o.precio) {
                    <small>{{ o.efectivo | pesos }} efectivo</small>
                  }
                </span>
              </button>
            }
          }
        </div>
      </div>
      <div class="modal-pie dos">
        <button type="button" class="btn secundario" (click)="panel.cerrar()">Seguir viendo</button>
        <button type="button" class="btn" [disabled]="!carrito.cantidad()" (click)="panel.reemplazar('carrito')">Ver carrito</button>
      </div>
    </app-modal>
  `,
})
export class OpcionesPanel {
  readonly producto = input.required<Producto>();
  protected panel = inject(PanelService);
  protected carrito = inject(CarritoService);
}
