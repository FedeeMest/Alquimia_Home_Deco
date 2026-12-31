import { computed, Directive, input, linkedSignal } from '@angular/core';
import { fotoCloudinary } from '../../utils/foto';

/** <img [appFoto]="url" [ancho]="600">. Si la versión recortada falla, muestra la original. */
@Directive({
  selector: 'img[appFoto]',
  host: { '[src]': 'src()', '(error)': 'src.set(appFoto())' },
})
export class FotoDirective {
  readonly appFoto = input.required<string>();
  readonly ancho = input(600);
  private preparada = computed(() => fotoCloudinary(this.appFoto(), this.ancho()));
  protected src = linkedSignal(() => this.preparada());
}
