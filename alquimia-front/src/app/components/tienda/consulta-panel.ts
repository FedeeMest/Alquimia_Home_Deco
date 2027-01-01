import { Component, inject, OnDestroy, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AvisosService } from '../../services/avisos.service';
import { ConsultaService, Linea } from '../../services/consulta.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { aTarjeta } from '../../utils/tienda';
import { FotoDirective } from './foto.directive';
import { Modal } from './modal';
import { PesosPipe } from './pesos.pipe';
import { TextoWhatsapp } from './texto-whatsapp';

@Component({
  selector: 'app-consulta-panel',
  imports: [FotoDirective, Modal, PesosPipe, TextoWhatsapp],
  templateUrl: './consulta-panel.html',
})
export class ConsultaPanel implements OnDestroy {
  protected consulta = inject(ConsultaService);
  protected panel = inject(PanelService);
  protected tienda = inject(TiendaService);
  private avisos = inject(AvisosService);
  private router = inject(Router);
  protected copiado = signal('');

  protected precio = (l: Linea) => l.opcion ?? aTarjeta(l.producto)!;
  protected ruta = (l: Linea): string => `/producto/${l.producto.id}${l.opcion ? `?opcion=${l.opcion.id}` : ''}`;

  protected elegir(l: Linea, e: Event): void {
    this.consulta.elegirTamano(l, Number((e.target as HTMLSelectElement).value) || null);
  }

  protected sumarOtro(): void {
    this.avisos.mostrar('Tocá Consultar en otro producto y lo sumamos al mensaje');
    if (this.router.url.startsWith('/catalogo')) this.panel.cerrar();
    else this.panel.salirA('/catalogo');
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.consulta.mensaje());
      this.copiado.set('Copiado');
    } catch {
      this.copiado.set('No se pudo copiar');
    }
    setTimeout(() => this.copiado.set(''), 1800);
  }

  ngOnDestroy(): void {
    this.consulta.terminar();
  }
}
