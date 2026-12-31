import { afterNextRender, Directive, effect, ElementRef, inject, Injector, input } from '@angular/core';

/** En una fila que se desliza, deja a la vista el botón marcado cada vez que cambia. No mueve la página. */
@Directive({ selector: '[appActivaALaVista]' })
export class ActivaALaVista {
  readonly appActivaALaVista = input.required<number>();
  private fila = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const injector = inject(Injector);
    effect(() => {
      const i = this.appActivaALaVista();
      afterNextRender(
        () => {
          const boton = this.fila.children[i];
          if (!boton) return;
          const f = this.fila.getBoundingClientRect();
          const b = boton.getBoundingClientRect();
          this.fila.scrollLeft += b.left + b.width / 2 - (f.left + f.width / 2);
        },
        { injector },
      );
    });
  }
}
