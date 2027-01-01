import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Filtros, filtrar, Orden, SIN_FILTROS } from '../utils/tienda';
import { TiendaService } from './tienda.service';

const POR_PAGINA = 24;
const numero = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : null);

/** Filtros del catálogo. Se guardan en la dirección: se pueden compartir y no se pierden al recargar. */
@Injectable({ providedIn: 'root' })
export class FiltrosService {
  private router = inject(Router);
  private tienda = inject(TiendaService);

  readonly filtros = signal<Filtros>(SIN_FILTROS);
  readonly categoria = signal('');
  readonly cuantos = signal(POR_PAGINA);

  readonly resultado = computed(() => {
    // Un link con una categoría que cambió de nombre muestra todo el catálogo, no una página vacía
    const existe = this.tienda.categorias().some((c) => c.slug === this.categoria());
    return filtrar(this.tienda.productos(), existe ? this.categoria() : '', this.filtros());
  });
  readonly visibles = computed(() => this.resultado().tarjetas.slice(0, this.cuantos()));
  readonly activos = computed(() => {
    const f = this.filtros();
    return Number(f.min !== null || f.max !== null) + Number(f.disponible) + Number(f.orden !== 'relevantes');
  });

  private consulta = '';
  private panelAnterior = '';

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.leerDireccion());
    this.leerDireccion();
  }

  cambiar(parcial: Partial<Filtros>): void {
    this.filtros.update((f) => ({ ...f, ...parcial }));
    this.cuantos.set(POR_PAGINA);
    this.escribirDireccion();
  }

  private escribirDireccion(): void {
    const f = this.filtros();
    const arbol = this.router.parseUrl(this.router.url);
    const { q, min, max, orden, disponible, ...resto } = arbol.queryParams;
    arbol.queryParams = {
      ...resto,
      ...(f.q ? { q: f.q } : {}),
      ...(f.min !== null ? { min: f.min } : {}),
      ...(f.max !== null ? { max: f.max } : {}),
      ...(f.orden !== 'relevantes' ? { orden: f.orden } : {}),
      ...(f.disponible ? { disponible: 1 } : {}),
    };
    // Se conserva el estado para que "atrás" siga cerrando el panel de filtros
    this.router.navigateByUrl(arbol, { replaceUrl: true, state: { panelPropio: history.state?.panelPropio, filtros: true } });
  }

  mostrarMas(): void {
    this.cuantos.update((n) => n + POR_PAGINA);
  }

  private leerDireccion(): void {
    const arbol = this.router.parseUrl(this.router.url);
    const partes = arbol.root.children['primary']?.segments.map((s) => s.path) ?? [];
    const panelAnterior = this.panelAnterior;
    this.panelAnterior = arbol.queryParams['panel'] ?? '';
    if (partes[0] !== 'catalogo') return;
    // Al cerrar el panel de filtros se vuelve a la dirección previa, que tiene los filtros viejos: valen los nuevos
    if (panelAnterior === 'filtros' && !this.panelAnterior) {
      this.escribirDireccion();
      return;
    }
    // Lo acabamos de escribir nosotros: leerlo de vuelta pisaría lo que se sigue tipeando
    const propio = this.router.getCurrentNavigation()?.extras.state?.['filtros'];
    if (!propio) {
      const p = arbol.queryParams as Record<string, string | undefined>;
      const orden = (['menor', 'mayor', 'nombre'] as Orden[]).find((o) => o === p['orden']) ?? 'relevantes';
      this.filtros.set({ q: p['q'] ?? '', min: numero(p['min']), max: numero(p['max']), orden, disponible: p['disponible'] === '1' });
    }
    const consulta = `${partes[1] ?? ''}|${JSON.stringify(this.filtros())}`;
    if (consulta !== this.consulta) {
      if (this.consulta) this.cuantos.set(POR_PAGINA);
      this.consulta = consulta;
    }
    this.categoria.set(partes[1] ?? '');
  }
}
