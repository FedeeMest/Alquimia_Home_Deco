import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-cantidad',
  host: { class: 'cantidad' },
  template: `
    <button type="button" aria-label="Quitar uno" [disabled]="valor() <= min()" (click)="cambiar.emit(-1)">−</button>
    <span [attr.aria-label]="'Cantidad: ' + valor()">{{ valor() }}</span>
    <button type="button" aria-label="Agregar uno" [disabled]="valor() >= max()" (click)="cambiar.emit(1)">+</button>
  `,
})
export class Cantidad {
  readonly valor = input.required<number>();
  readonly min = input(0);
  readonly max = input(99);
  readonly cambiar = output<1 | -1>();
}
