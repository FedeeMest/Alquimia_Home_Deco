import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { DashboardComponent } from '../dashboard/dashboard';
import { EstadisticasComponent } from '../estadisticas/estadisticas';
import { ReporteProductosComponent } from '../reporte-productos/reporte-productos';

type Vista = 'hoy' | 'general' | 'productos';

/** Una sola pantalla de Estadísticas con pestañas: Hoy, General y Por producto. */
@Component({
  selector: 'app-estadisticas-hub',
  standalone: true,
  imports: [CommonModule, DashboardComponent, EstadisticasComponent, ReporteProductosComponent],
  templateUrl: './estadisticas-hub.html'
})
export class EstadisticasHubComponent {
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly pestanas: { id: Vista; titulo: string; detalle: string }[] = [
    { id: 'hoy', titulo: 'Hoy', detalle: 'Ventas y caja del día' },
    { id: 'general', titulo: 'General', detalle: 'Top 10, ferias, catálogo y cobranzas' },
    { id: 'productos', titulo: 'Por producto', detalle: 'Unidades, ganancia y margen' },
  ];

  vista = toSignal(
    this.route.queryParamMap.pipe(map(q => (['hoy', 'general', 'productos'].includes(q.get('vista') || '') ? q.get('vista') : 'hoy') as Vista)),
    { initialValue: 'hoy' as Vista }
  );

  elegir(v: Vista) {
    this.router.navigate([], { relativeTo: this.route, queryParams: { vista: v }, replaceUrl: true });
  }
}
