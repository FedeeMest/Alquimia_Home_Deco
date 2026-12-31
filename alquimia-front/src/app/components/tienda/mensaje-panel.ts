import { Component, computed, inject, signal } from '@angular/core';
import { ConsultaService } from '../../services/consulta.service';
import { PanelService } from '../../services/panel.service';
import { Modal } from './modal';

@Component({
  selector: 'app-mensaje-panel',
  imports: [Modal],
  template: `
    <app-modal titulo="Tu mensaje" (cerrar)="panel.cerrar()">
      <div class="modal-cuerpo">
        <!-- prettier-ignore -->
        <div class="mensaje">@for (t of partes(); track $index) {@if (t.negrita) {<b>{{ t.texto }}</b>} @else {{{ t.texto }}}}</div>
      </div>
      <div class="modal-pie dos">
        <button type="button" class="btn secundario" (click)="copiar()">{{ copiado() || 'Copiar mensaje' }}</button>
        <a class="btn whatsapp" target="_blank" rel="noopener" [href]="consulta.enlace()" (click)="consulta.registrarEnvio()"
          >Abrir WhatsApp</a
        >
      </div>
    </app-modal>
  `,
})
export class MensajePanel {
  protected panel = inject(PanelService);
  protected consulta = inject(ConsultaService);
  protected copiado = signal('');

  /** "*texto*" se muestra en negrita, como en WhatsApp */
  protected partes = computed(() =>
    this.consulta
      .mensaje()
      .split(/\*(.+?)\*/)
      .map((texto, i) => ({ texto, negrita: i % 2 === 1 }))
      .filter((p) => p.texto),
  );

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.consulta.mensaje());
      this.copiado.set('Copiado');
    } catch {
      this.copiado.set('No se pudo copiar');
    }
    setTimeout(() => this.copiado.set(''), 1800);
  }
}
