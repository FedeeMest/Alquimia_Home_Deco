import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, untracked, viewChild } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ConsultaService } from '../../services/consulta.service';
import { FiltrosService } from '../../services/filtros.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { pesos } from '../../utils/precio';
import { Filtros, SIN_FILTROS } from '../../utils/tienda';
import { TarjetaProducto } from '../tienda/tarjeta-producto';

@Component({
  selector: 'app-catalogo-publico',
  imports: [RouterLink, TarjetaProducto],
  templateUrl: './catalogo-publico.html',
  host: { class: 'tienda pagina' },
})
export class CatalogoPublicoComponent {
  protected tienda = inject(TiendaService);
  protected filtros = inject(FiltrosService);
  protected panel = inject(PanelService);
  protected consulta = inject(ConsultaService);
  private injector = inject(Injector);

  private barra = viewChild.required<ElementRef<HTMLElement>>('barra');
  private pestanas = viewChild.required<ElementRef<HTMLElement>>('pestanas');

  protected categoria = computed(() => this.tienda.categorias().find((c) => c.slug === this.filtros.categoria()));
  protected titulo = computed(() => this.categoria()?.nombre ?? 'Catálogo');
  /** Lo más vendido, a un toque desde la portada del catálogo */
  protected manteles = computed(() =>
    this.filtros.categoria() || this.filtros.filtros().q || this.filtros.activos()
      ? undefined
      : this.tienda.categorias().find((c) => c.slug.includes('mantel')),
  );

  /** Filtros aplicados, para poder quitarlos de a uno */
  protected etiquetas = computed(() => {
    const { min, max, orden, disponible } = this.filtros.filtros();
    const e: { texto: string; quitar: Partial<Filtros> }[] = [];
    if (min !== null || max !== null) {
      const texto =
        min !== null && max !== null ? `${pesos(min)} a ${pesos(max)}` : min !== null ? `Desde ${pesos(min)}` : `Hasta ${pesos(max!)}`;
      e.push({ texto, quitar: { min: null, max: null } });
    }
    if (disponible) e.push({ texto: 'Con stock', quitar: { disponible: false } });
    const nombres = { relevantes: '', menor: 'Menor precio', mayor: 'Mayor precio', nombre: 'De la A a la Z' };
    if (orden !== 'relevantes') e.push({ texto: nombres[orden], quitar: { orden: 'relevantes' } });
    return e;
  });

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    const descripcion =
      'Explorá nuestro catálogo de fragancias, textiles y decoración. Armá tu carrito y hacé tu pedido fácilmente.';
    effect(() => {
      const titulo = `${this.titulo()} | Alquimia Home Deco`;
      title.setTitle(titulo);
      meta.updateTag({ name: 'description', content: descripcion });
      meta.updateTag({ property: 'og:title', content: titulo });
      meta.updateTag({ property: 'og:description', content: descripcion });
      meta.updateTag({ property: 'og:image', content: 'https://alquimia-home-deco.vercel.app/assets/images/hero_house.jpg' });
      meta.updateTag({ property: 'og:url', content: 'https://alquimia-home-deco.vercel.app/catalogo' });
    });

    // Deja a la vista la pestaña de la categoría actual
    effect(() => {
      this.filtros.categoria();
      if (!this.tienda.categorias().length) return;
      afterNextRender(
        () => {
          const caja = this.pestanas().nativeElement;
          const activa = caja.querySelector<HTMLElement>('[aria-current]');
          if (activa) caja.scrollLeft = activa.offsetLeft - caja.offsetLeft - 60;
        },
        { injector: this.injector },
      );
    });

    // Al cambiar un filtro se vuelve al comienzo de los resultados, sin tocar nada si ya se están viendo
    let primera = true;
    effect(() => {
      this.filtros.filtros();
      if (primera) {
        primera = false;
        return;
      }
      untracked(() => this.irAResultados());
    });
  }

  protected escribir(e: Event): void {
    this.filtros.cambiar({ q: (e.target as HTMLInputElement).value });
  }

  protected limpiar(campo: HTMLInputElement): void {
    this.filtros.cambiar({ q: '' });
    campo.focus();
  }

  protected verTodo(): void {
    this.filtros.cambiar(SIN_FILTROS);
  }

  private irAResultados(): void {
    const barra = this.barra().nativeElement;
    const inicio = (barra.previousElementSibling as HTMLElement).getBoundingClientRect().bottom + scrollY;
    // La barra queda pegada debajo de la cabecera en la compu, y arriba de todo en el celular
    const tope = parseFloat(getComputedStyle(barra).top) || 0;
    if (scrollY > inicio - tope) scrollTo(0, inicio - tope);
  }
}
