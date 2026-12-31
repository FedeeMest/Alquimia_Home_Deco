import { afterNextRender, Component, ElementRef, input, OnDestroy, output, viewChild } from '@angular/core';

let contador = 0;

/** <dialog> nativo: trae el foco atrapado, la tecla Escape y el fondo bloqueado. */
@Component({
  selector: 'app-modal',
  host: { class: 'contents' },
  template: `
    <dialog
      #dialogo
      [class]="clase()"
      [attr.aria-labelledby]="id"
      (cancel)="$event.preventDefault(); cerrar.emit()"
      (click)="alTocarFondo($event)"
    >
      <div class="modal-cabeza">
        <h2 [id]="id">{{ titulo() }}</h2>
        <button type="button" class="btn-icono" aria-label="Cerrar" (click)="cerrar.emit()">
          <svg width="22" height="22" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
            <path d="m4 4 14 14M18 4 4 18" />
          </svg>
        </button>
      </div>
      <ng-content />
    </dialog>
  `,
})
export class Modal implements OnDestroy {
  readonly titulo = input.required<string>();
  readonly clase = input('');
  readonly cerrar = output<void>();

  protected readonly id = `modal-${++contador}`;
  private dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  ngOnDestroy(): void {
    // Cerrarlo antes de que salga de la página devuelve el foco a donde estaba
    this.dialogo().nativeElement.close();
  }

  protected alTocarFondo(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) this.cerrar.emit();
  }
}
