import { Component, ViewChild, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { NavbarComponent } from '../navbar.component/navbar.component';
import { CommonModule } from '@angular/common';

// Nombre que se muestra en la barra superior del celular según la pantalla
const TITULOS: [RegExp, string][] = [
  [/^\/admin\/productos\/nuevo/, 'Nuevo Producto'],
  [/^\/admin\/productos\/editar/, 'Editar Producto'],
  [/^\/admin\/productos/, 'Productos'],
  [/^\/admin\/etiquetas/, 'Etiquetas'],
  [/^\/admin\/clientes\/nuevo/, 'Nuevo Cliente'],
  [/^\/admin\/clientes\/editar/, 'Editar Cliente'],
  [/^\/admin\/clientes/, 'Clientes'],
  [/^\/admin\/verificador/, 'Buscador de Precios'],
  [/^\/admin\/cierre-caja/, 'Cierre de Caja'],
  [/^\/admin\/historial-cierres/, 'Historial de Cierres'],
  [/^\/admin\/carga-camion/, 'Logística'],
  [/^\/admin\/nueva_venta/, 'Nueva Venta'],
  [/^\/admin\/ventas\/./, 'Detalle de Venta'],
  [/^\/admin\/ventas/, 'Ventas'],
  [/^\/admin\/control-stock/, 'Auditoría de Stock'],
  [/^\/admin\/clasificaciones/, 'Categorías y proveedores'],
  [/^\/admin\/configuracion/, 'Configuración'],
  [/^\/admin\/estadisticas/, 'Estadísticas'],
];

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, NavbarComponent, CommonModule],
  templateUrl: `./main-layout.html`,
  host: { '(focusout)': 'acomodar()' }
})
export class MainLayoutComponent {
  // Recuperamos la lógica del menú móvil
  @ViewChild(NavbarComponent) navbar!: NavbarComponent;
  private router = inject(Router);

  private url = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  titulo() {
    const u = this.url().split('?')[0];
    return TITULOS.find(([r]) => r.test(u))?.[1] ?? 'Inicio';
  }

  enNuevaVenta() {
    return this.url().startsWith('/admin/nueva_venta');
  }

  // El iPhone corre la página para mostrar el campo arriba del teclado y a veces no la devuelve
  acomodar() {
    setTimeout(() => {
      if (!document.activeElement?.matches('input, select, textarea')) window.scrollTo(0, 0);
    }, 100);
  }

  toggleMobileMenu() {
    this.navbar.toggleMobileMenu();
  }
}
