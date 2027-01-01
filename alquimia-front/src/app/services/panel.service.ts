import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Location } from '@angular/common';
import { filter } from 'rxjs';

/**
 * Paneles que se abren sobre la página (consulta, filtros, visor...). Viven en la dirección como ?panel=...
 * para que el botón "atrás" del celular los cierre en lugar de sacar a la persona de la tienda.
 */
@Injectable({ providedIn: 'root' })
export class PanelService {
  private router = inject(Router);
  private location = inject(Location);

  /** Por ejemplo "consulta" o "visor:62:0" */
  readonly abierto = signal('');
  readonly tipo = computed(() => this.abierto().split(':')[0]);
  readonly parametros = computed(() => this.abierto().split(':').slice(1));

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.abierto.set(this.router.parseUrl(this.router.url).queryParams['panel'] ?? '');
    });
  }

  abrir(panel: string): void {
    this.router.navigateByUrl(this.url(panel), { state: { panelPropio: true } });
  }

  /** Cambia el panel sin sumar un paso al historial */
  reemplazar(panel: string): void {
    this.router.navigateByUrl(this.url(panel), { replaceUrl: true, state: { panelPropio: history.state?.panelPropio } });
  }

  cerrar(): void {
    if (history.state?.panelPropio) this.location.back();
    // Llegó con el panel ya abierto en el link: no hay un paso anterior nuestro al que volver
    else this.router.navigateByUrl(this.url(null), { replaceUrl: true });
  }

  /** Va a otra página ocupando el lugar del panel, así "atrás" no lo vuelve a abrir */
  salirA(ruta: string): void {
    this.router.navigateByUrl(ruta, { replaceUrl: true });
  }

  private url(panel: string | null) {
    const arbol = this.router.parseUrl(this.router.url);
    const { panel: _, ...resto } = arbol.queryParams;
    arbol.queryParams = panel ? { ...resto, panel } : resto;
    return arbol;
  }
}
