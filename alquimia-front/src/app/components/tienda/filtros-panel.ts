import { Component, computed, inject } from '@angular/core';
import { FiltrosService } from '../../services/filtros.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { aNumero, conPuntos } from '../../utils/precio';
import { Orden } from '../../utils/tienda';
import { Modal } from './modal';

@Component({
  selector: 'app-filtros-panel',
  imports: [Modal],
  template: `
    @let f = filtros.filtros();
    <app-modal titulo="Filtros" (cerrar)="panel.cerrar()">
      <div class="modal-cuerpo">
        <span class="rotulo primero">Ordenar</span>
        <div class="segmentos">
          @for (o of ordenes; track o.valor) {
            <button type="button" [attr.aria-pressed]="f.orden === o.valor" (click)="filtros.cambiar({ orden: o.valor })">
              {{ o.texto }}
            </button>
          }
        </div>
        <span class="rotulo">Precio con tarjeta</span>
        <div class="segmentos rangos">
          @for (r of rangos(); track r.texto) {
            @let activo = f.min === r.min && f.max === r.max;
            <button
              type="button"
              [attr.aria-pressed]="activo"
              (click)="filtros.cambiar(activo ? { min: null, max: null } : { min: r.min, max: r.max })"
            >
              {{ r.texto }}
            </button>
          }
        </div>
        <div class="dos">
          <label>Mínimo<input class="entrada" inputmode="numeric" [value]="conPuntos(f.min)" (input)="precio('min', $event)" /></label>
          <label>Máximo<input class="entrada" inputmode="numeric" [value]="conPuntos(f.max)" (input)="precio('max', $event)" /></label>
        </div>
        @if (hayAgotados()) {
          <span class="rotulo">Disponibilidad</span>
          <div class="segmentos">
            <button type="button" [attr.aria-pressed]="f.disponible" (click)="filtros.cambiar({ disponible: !f.disponible })">
              Solo con stock
            </button>
          </div>
        }
      </div>
      <div class="modal-pie dos">
        <button
          type="button"
          class="btn secundario"
          (click)="filtros.cambiar({ min: null, max: null, orden: 'relevantes', disponible: false })"
        >
          Limpiar
        </button>
        <button type="button" class="btn" (click)="panel.cerrar()">
          @let n = filtros.resultado().tarjetas.length;
          {{ n ? 'Ver ' + n + (n === 1 ? ' producto' : ' productos') : 'Sin resultados' }}
        </button>
      </div>
    </app-modal>
  `,
})
export class FiltrosPanel {
  protected panel = inject(PanelService);
  protected filtros = inject(FiltrosService);
  private tienda = inject(TiendaService);
  protected conPuntos = conPuntos;

  protected rangos = computed(() =>
    this.tienda.rangos().map((r) => ({
      ...r,
      texto: r.min === null ? `Hasta ${conPuntos(r.max)}` : r.max === null ? `Más de ${conPuntos(r.min)}` : `${conPuntos(r.min)} a ${conPuntos(r.max)}`,
    })),
  );
  protected ordenes: { valor: Orden; texto: string }[] = [
    { valor: 'relevantes', texto: 'Más relevantes' },
    { valor: 'menor', texto: 'Menor precio' },
    { valor: 'mayor', texto: 'Mayor precio' },
    { valor: 'nombre', texto: 'De la A a la Z' },
  ];
  protected hayAgotados = computed(() => this.tienda.productos().some((p) => p.opciones.some((o) => !o.stock)));

  protected precio(campo: 'min' | 'max', e: Event): void {
    this.filtros.cambiar({ [campo]: aNumero((e.target as HTMLInputElement).value) });
  }
}
