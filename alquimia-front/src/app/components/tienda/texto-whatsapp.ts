import { Component, computed, input } from '@angular/core';

/** El mensaje como se ve en WhatsApp: "*texto*" va en negrita */
@Component({
  selector: 'app-texto-whatsapp',
  // prettier-ignore
  template: `@for (t of partes(); track $index) {@if (t.negrita) {<b>{{ t.texto }}</b>} @else {{{ t.texto }}}}`,
})
export class TextoWhatsapp {
  readonly texto = input.required<string>();
  protected partes = computed(() =>
    this.texto()
      .split(/\*([^*\n]+)\*/)
      .map((texto, i) => ({ texto, negrita: i % 2 === 1 }))
      .filter((p) => p.texto),
  );
}
