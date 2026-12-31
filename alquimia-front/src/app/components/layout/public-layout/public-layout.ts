import { Component, computed, inject, OnDestroy } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CarritoService } from '../../../services/carrito.service';
import { PanelService } from '../../../services/panel.service';
import { ScrollService } from '../../../services/scroll.service';
import { TiendaService } from '../../../services/tienda.service';
import { enlaceWhatsApp } from '../../../utils/contacto';
import { Avisos } from '../../tienda/avisos';
import { CarritoPanel } from '../../tienda/carrito-panel';
import { CategoriasPanel } from '../../tienda/categorias-panel';
import { FiltrosPanel } from '../../tienda/filtros-panel';
import { MensajePanel } from '../../tienda/mensaje-panel';
import { OpcionesPanel } from '../../tienda/opciones-panel';
import { Visor } from '../../tienda/visor';

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive, CommonModule,
    Avisos, CarritoPanel, CategoriasPanel, FiltrosPanel, MensajePanel, OpcionesPanel, Visor
  ],
  templateUrl: './public-layout.html'
})
export class PublicLayoutComponent implements OnDestroy {
  protected carrito = inject(CarritoService);
  protected panel = inject(PanelService);
  private tienda = inject(TiendaService);
  private scroll = inject(ScrollService);
  private router = inject(Router);

  currentYear = new Date().getFullYear();
  enlaceWhatsApp = enlaceWhatsApp;

  /** Producto del panel abierto: "opciones:62" o "visor:62:0" (la foto) */
  protected producto = computed(() => this.tienda.producto(this.panel.parametros()[0] ?? ''));
  protected foto = computed(() => Number(this.panel.parametros()[1]) || 0);

  // --- LÓGICA DEL MENÚ MÓVIL ---
  menuAbierto = false;

  constructor() {
    this.tienda.cargar();
    this.scroll.iniciar();
    // Deja lugar abajo para la barra del celular (así no tapa el pie de página)
    document.body.classList.add('con-barra-inferior');
  }

  ngOnDestroy() {
    this.scroll.detener();
    document.body.classList.remove('con-barra-inferior');
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  cerrarMenu() {
    this.menuAbierto = false;
  }

  async buscar() {
    this.cerrarMenu();
    if (!this.router.url.startsWith('/catalogo')) await this.router.navigateByUrl('/catalogo');
    // Espera a que el catálogo esté en pantalla
    setTimeout(() => document.querySelector<HTMLInputElement>('#buscador')?.focus());
  }
}
