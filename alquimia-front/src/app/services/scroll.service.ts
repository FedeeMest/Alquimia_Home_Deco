import { afterNextRender, inject, Injectable, Injector } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Subscription } from 'rxjs';

/**
 * Al volver con "atrás" deja la página donde estaba; al entrar a una nueva, arriba.
 * El del router no sirve acá: sube la página también al abrir un panel o tocar un filtro.
 * Solo trabaja mientras se ve la tienda: el panel interno sigue como siempre.
 */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private router = inject(Router);
  private injector = inject(Injector);
  private posiciones = new Map<number, number>();
  private ultima = 0;
  private restaurar: number | null = null;
  private ruta = '';
  private suscripcion?: Subscription;

  iniciar(): void {
    history.scrollRestoration = 'manual';
    this.ruta = '';
    this.suscripcion = this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) {
        this.posiciones.set(this.ultima, scrollY);
        this.restaurar = e.navigationTrigger === 'popstate' ? (e.restoredState?.navigationId ?? null) : null;
      } else if (e instanceof NavigationEnd) {
        this.ultima = e.id;
        const ruta = e.urlAfterRedirects.split(/[?#]/)[0];
        const cambio = ruta !== this.ruta;
        this.ruta = ruta;
        if (!cambio) return;
        const y = this.restaurar === null ? 0 : (this.posiciones.get(this.restaurar) ?? 0);
        afterNextRender(() => scrollTo(0, y), { injector: this.injector });
      }
    });
  }

  detener(): void {
    this.suscripcion?.unsubscribe();
    history.scrollRestoration = 'auto';
  }
}
