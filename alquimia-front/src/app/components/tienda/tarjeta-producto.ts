import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsultaService } from '../../services/consulta.service';
import { PanelService } from '../../services/panel.service';
import { Tarjeta } from '../../utils/tienda';
import { FotoDirective } from './foto.directive';
import { IconoLupa } from './icono-lupa';
import { PesosPipe } from './pesos.pipe';
import { ZoomCursor } from './zoom-cursor.directive';

@Component({
  selector: 'app-tarjeta-producto',
  imports: [RouterLink, FotoDirective, IconoLupa, PesosPipe, ZoomCursor],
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
    <button type="button" class="btn" [class.secundario]="!p.disponible || consulta.tiene(p.id)" (click)="consulta.consultar(p)">
      {{ consulta.tiene(p.id) ? 'En tu consulta' : 'Consultar' }}
    </button>
  `,
})
export class TarjetaProducto {
  readonly tarjeta = input.required<Tarjeta>();

  protected panel = inject(PanelService);
  protected consulta = inject(ConsultaService);
}
