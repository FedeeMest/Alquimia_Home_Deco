import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FiltrosService } from '../../services/filtros.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { Modal } from './modal';

/** En el celular, todas las categorías juntas: son muchas para buscarlas deslizando las pestañas. */
@Component({
  selector: 'app-categorias-panel',
  imports: [Modal],
  template: `
    <app-modal titulo="Categorías" (cerrar)="panel.cerrar()">
      <div class="modal-cuerpo">
        <div class="lista-categorias">
          <button type="button" [attr.aria-pressed]="!filtros.categoria()" (click)="ir('')">
            <span>Todo el catálogo</span><small>{{ tienda.productos().length }}</small>
          </button>
          @for (c of tienda.categorias(); track c.slug) {
            <button type="button" [attr.aria-pressed]="filtros.categoria() === c.slug" (click)="ir(c.slug)">
              <span>{{ c.nombre }}</span><small>{{ c.cantidad }}</small>
            </button>
          }
        </div>
      </div>
    </app-modal>
  `,
})
export class CategoriasPanel {
  protected panel = inject(PanelService);
  protected filtros = inject(FiltrosService);
  protected tienda = inject(TiendaService);
  private router = inject(Router);

  protected ir(slug: string): void {
    const { panel: _, ...queryParams } = this.router.parseUrl(this.router.url).queryParams;
    const arbol = this.router.createUrlTree(slug ? ['/catalogo', slug] : ['/catalogo'], { queryParams });
    this.panel.salirA(this.router.serializeUrl(arbol));
  }
}
