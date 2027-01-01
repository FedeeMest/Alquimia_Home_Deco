import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { ConfiguracionService } from '../../services/configuracion.service';
import { NotificationService } from '../../services/notification.service';
import { ProductoService } from '../../services/producto.service';
import { MensajesWhatsapp } from './mensajes-whatsapp';
import { ConfirmService } from '../../services/confirm.service';

interface Simulacion {
  total_productos: number;
  cambian: number;
  suben: number;
  bajan: number;
  ejemplos: { nombre: string; tarjeta_antes: number; tarjeta_despues: number }[];
}

@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [CommonModule, FormsModule, MensajesWhatsapp],
  templateUrl: './configuracion.html'
})
export class ConfiguracionComponent implements OnInit {
  private configService = inject(ConfiguracionService);
  private notification = inject(NotificationService);
  private cd = inject(ChangeDetectorRef);
  private productoService = inject(ProductoService);
  private confirmService = inject(ConfirmService);

  // Qué acción está trabajando (para mostrar "Calculando..." en su botón)
  trabajando: '' | 'porcentajes' | 'ganancia' | 'costo' = '';
  gananciaMasiva: number | null = null;

  config: any = { porcentaje_efectivo: 0, porcentaje_tarjeta: 0, porcentaje_local: 0 };

  ngOnInit() {
    this.configService.obtener().subscribe({
      next: (res) => {
        this.config = res;
        this.cd.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.notification.show('Error al cargar configuración', 'error');
      }
    });
  }

  guardar() {
    this.configService.guardar(this.config).subscribe({
      next: () => this.notification.show('Configuración guardada', 'success'),
      error: () => this.notification.show('Error al guardar', 'error')
    });
  }

  private pesos(n: number) {
    return '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');
  }

  /**
   * Flujo común de los 3 recálculos: 1) simula en el servidor sin guardar,
   * 2) muestra cuántos precios cambian y ejemplos, 3) aplica solo si se confirma.
   */
  private async recalcular(
    accion: 'porcentajes' | 'ganancia' | 'costo',
    titulo: string,
    simular: () => Observable<any>,
    aplicar: () => Observable<any>
  ) {
    this.trabajando = accion;
    this.cd.detectChanges();
    try {
      const sim: Simulacion = await firstValueFrom(simular());
      this.trabajando = '';
      this.cd.detectChanges();

      if (!sim.cambian) {
        this.notification.show('No cambia ningún precio: ya están actualizados.', 'info');
        return;
      }

      const detalles = [
        { label: 'Productos que cambian', value: `${sim.cambian} de ${sim.total_productos}` },
        { label: 'Suben / bajan', value: `${sim.suben} suben · ${sim.bajan} bajan` },
        ...sim.ejemplos.map(e => ({ label: e.nombre, value: `${this.pesos(e.tarjeta_antes)} → ${this.pesos(e.tarjeta_despues)}` })),
      ];

      const ok = await this.confirmService.ask({
        title: titulo,
        message: 'Así quedarían los precios con tarjeta. Los ejemplos son los cambios más grandes.',
        details: detalles,
        requireText: 'CONFIRMAR',
        confirmText: `Cambiar ${sim.cambian} precios`,
        type: 'danger'
      });
      if (!ok) return;

      this.trabajando = accion;
      this.cd.detectChanges();
      await firstValueFrom(aplicar());
      this.notification.show(`Listo: se actualizaron ${sim.cambian} precios.`, 'success');
      if (accion === 'ganancia') this.gananciaMasiva = null;
    } catch (err) {
      console.error(err);
      this.notification.show('No se pudieron recalcular los precios', 'error');
    } finally {
      this.trabajando = '';
      this.cd.detectChanges();
    }
  }

  // 1) Aplica a todos los productos los % de efectivo / tarjeta / local de arriba
  async aplicarATodos() {
    // Guarda primero los porcentajes, porque el servidor usa los guardados
    try {
      await firstValueFrom(this.configService.guardar(this.config));
    } catch {
      this.notification.show('No se pudieron guardar los porcentajes', 'error');
      return;
    }
    await this.recalcular('porcentajes', 'Aplicar % de efectivo y tarjeta',
      () => this.configService.aplicarMasivo(true),
      () => this.configService.aplicarMasivo());
  }

  // 2) Pone la misma ganancia a todos los productos
  async aplicarGananciaMasiva() {
    if (this.gananciaMasiva === null || this.gananciaMasiva < 0) {
      this.notification.show('Ingresá un porcentaje de ganancia válido', 'error');
      return;
    }
    const g = this.gananciaMasiva;
    await this.recalcular('ganancia', `Ganancia de ${g}% para todos`,
      () => this.productoService.updateGananciaMasiva(g, true),
      () => this.productoService.updateGananciaMasiva(g));
  }

  // 3) Recalcula cada producto con su propio costo y ganancia (mantenimiento)
  async recalcularPrecios() {
    await this.recalcular('costo', 'Recalcular desde el costo',
      () => this.productoService.fixPrecios(true),
      () => this.productoService.fixPrecios());
  }
}
