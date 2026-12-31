import { Component, inject } from '@angular/core';
import { AvisosService } from '../../services/avisos.service';

@Component({
  selector: 'app-avisos',
  template: `
    <div class="avisos" role="status" [class.on]="avisos.actual()">
      @if (avisos.actual(); as a) {
        <span class="py-2">{{ a.texto }}</span>
        @if (a.accion; as accion) {
          <button type="button" (click)="avisos.cerrar(); accion.hacer()">{{ accion.texto }}</button>
        }
      }
    </div>
  `,
})
export class Avisos {
  protected avisos = inject(AvisosService);
}
