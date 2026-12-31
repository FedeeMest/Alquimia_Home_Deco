import { Directive, ElementRef, inject } from '@angular/core';

/** En la compu, la foto de la tarjeta se agranda siguiendo al mouse. */
@Directive({
  selector: '[appZoomCursor]',
  host: { '(pointermove)': 'mover($event)', '(pointerleave)': 'salir()' },
})
export class ZoomCursor {
  private el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected mover(e: PointerEvent): void {
    const foto = this.el.querySelector('img');
    if (!foto || e.pointerType !== 'mouse') return;
    const r = this.el.getBoundingClientRect();
    foto.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    foto.style.transform = 'scale(1.9)';
  }

  protected salir(): void {
    this.el.querySelector('img')?.style.removeProperty('transform');
  }
}
