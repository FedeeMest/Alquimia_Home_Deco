import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisosService } from '../../services/avisos.service';
import { CarritoService } from '../../services/carrito.service';
import { ConsultaService } from '../../services/consulta.service';
import { PanelService } from '../../services/panel.service';
import { Tarjeta } from '../../utils/tienda';
import { Cantidad } from './cantidad';
import { FotoDirective } from './foto.directive';
import { IconoLupa } from './icono-lupa';
import { PesosPipe } from './pesos.pipe';
import { ZoomCursor } from './zoom-cursor.directive';

@Component({
  selector: 'app-tarjeta-producto',
  imports: [RouterLink, Cantidad, FotoDirective, IconoLupa, PesosPipe, ZoomCursor],
  host: { class: 'tarjeta', '[class.agotada]': '!tarjeta().producto.disponible' },
  template: `
    @let t = tarjeta();
    @let p = t.producto;
    <a [routerLink]="['/producto', p.id]">
      <div class="foto" appZoomCursor>
        @if (p.fotos[0]; as f) {
          <img [appFoto]="f" [ancho]="600" [alt]="p.nombre" loading="lazy" draggable="false" />
        } @else {
          <span class="sin-foto">Sin foto</span>
        }
        @if (!p.disponible) {
          <em>Sin stock</em>
        }
      </div>
      <h3>{{ p.nombre }}</h3>
      <p class="precio">
        @if (t.desde) {
          <small>Desde </small>
        }
        {{ t.precio | pesos }} <small>tarjeta</small>
      </p>
      @if (t.efectivo < t.precio) {
        <p class="efectivo">{{ t.efectivo | pesos }} <small>efectivo/transf.</small></p>
      }
      <p class="medidas">{{ p.opciones.length > 1 ? p.opciones.length + ' tamaños' : p.opciones[0].nombre }}</p>
    </a>
    @if (p.fotos.length) {
      <div class="lupa-marco">
        <button type="button" class="lupa-btn" [attr.aria-label]="'Ampliar foto de ' + p.nombre" (click)="panel.abrir('visor:' + p.id + ':0')">
          <span><app-icono-lupa /></span>
        </button>
      </div>
    }
    @if (!p.disponible) {
      <button type="button" class="btn secundario" (click)="consulta.preparar({ tipo: 'producto', producto: p, opcion: null })">
        Consultar
      </button>
    } @else if (p.opciones.length > 1) {
      <button type="button" class="btn" [class.secundario]="enCarrito()" (click)="panel.abrir('opciones:' + p.id)">
        {{ enCarrito() ? enCarrito() + ' en tu carrito' : 'Elegir tamaño' }}
      </button>
    } @else if (!enCarrito()) {
      <button type="button" class="btn" (click)="agregar()">Agregar</button>
    } @else {
      <app-cantidad
        [valor]="enCarrito()"
        [max]="p.opciones[0].stock"
        (cambiar)="$event === 1 ? carrito.agregar(p.opciones[0]) : carrito.restar(p.opciones[0])"
      />
    }
  `,
})
export class TarjetaProducto {
  readonly tarjeta = input.required<Tarjeta>();

  protected panel = inject(PanelService);
  protected carrito = inject(CarritoService);
  protected consulta = inject(ConsultaService);
  private avisos = inject(AvisosService);

  protected enCarrito = computed(() => this.carrito.cantidadDeProducto(this.tarjeta().producto.id));

  protected agregar(): void {
    this.carrito.agregar(this.tarjeta().producto.opciones[0]);
    this.avisos.mostrar('Agregado a tu carrito', { texto: 'Ver carrito', hacer: () => this.panel.abrir('carrito') });
  }
}
