import { ConfirmService } from '../../../services/confirm.service';
import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../../services/auth.service'; //
import { ProductoService } from '../../../services/producto.service';
import { NotificationService } from '../../../services/notification.service';

interface Opcion { nombre: string; ruta: string; tambien?: string } // tambien: otra pantalla que pertenece a la misma opción
interface Grupo { id: string; nombre: string; icono: string; opciones: Opcion[] }

// El menú lateral. Para sumar una pantalla alcanza con agregar un renglón en su grupo.
const MENU: Grupo[] = [
  {
    id: 'ventas', nombre: 'Ventas',
    icono: 'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z',
    opciones: [
      { nombre: 'Listado de ventas', ruta: '/admin/ventas' },
      { nombre: 'Cierre de caja', ruta: '/admin/cierre-caja', tambien: '/admin/historial-cierres' },
      { nombre: 'Clientes', ruta: '/admin/clientes' },
      { nombre: 'Estadísticas', ruta: '/admin/estadisticas' },
    ],
  },
  {
    id: 'productos', nombre: 'Productos',
    icono: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
    opciones: [
      { nombre: 'Listado de productos', ruta: '/admin/productos' },
      { nombre: 'Categorías y proveedores', ruta: '/admin/clasificaciones' },
      { nombre: 'Buscador de precios', ruta: '/admin/verificador' },
      { nombre: 'Imprimir etiquetas', ruta: '/admin/etiquetas' },
    ],
  },
  {
    id: 'stock', nombre: 'Stock y transporte',
    icono: 'M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z',
    opciones: [
      { nombre: 'Auditoría de stock', ruta: '/admin/control-stock' },
      { nombre: 'Carga de transporte', ruta: '/admin/carga-camion' },
    ],
  },
  {
    id: 'sistema', nombre: 'Sistema',
    icono: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
    opciones: [
      { nombre: 'Configuración', ruta: '/admin/configuracion' },
    ],
  },
];

@Component({
  selector: 'app-navbar',
  standalone: true, // Asegúrate de que esto coincida con tu config (puede ser standalone: true o no, según tu versión)
  imports: [CommonModule, RouterLink],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css'
})
export class NavbarComponent {
  private confirmService = inject(ConfirmService);
  authService = inject(AuthService);
  productoService = inject(ProductoService);
  notificationService = inject(NotificationService);
  router = inject(Router);
  
  isMobileMenuOpen = false;
  cargandoSync = false;

  menu = MENU;
  private url = toSignal(
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url), startWith(this.router.url)),
    { initialValue: this.router.url }
  );
  /** Grupo desplegado: uno solo a la vez, para que el menú no se haga largo. */
  abierto = signal<string | null>(null);

  constructor() {
    // Al cambiar de pantalla queda a la vista el grupo donde está
    effect(() => {
      this.url();
      const grupo = this.menu.find(g => this.contieneActual(g));
      if (grupo) this.abierto.set(grupo.id);
    });
  }

  esActual(o: Opcion) {
    const u = this.url().split(/[?#]/)[0];
    return [o.ruta, o.tambien].some(r => !!r && (u === r || u.startsWith(r + '/')));
  }

  contieneActual(g: Grupo) {
    return g.opciones.some(o => this.esActual(o));
  }

  alternar(id: string) {
    this.abierto.update(a => a === id ? null : id);
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }

  closeMobileMenu() {
    this.isMobileMenuOpen = false;
  }

  logout() {
    this.authService.logout();
    this.closeMobileMenu();
  }
  async descargarPrecios() {
    // El confirm nativo está bien por ahora para asegurar la intención
    const ok = await this.confirmService.ask({
      title: 'Descargar lista de precios',
      message: 'Se descarga la lista de precios actual para consultarla sin internet.',
      confirmText: 'Descargar', type: 'info'
    });
    if (!ok) return;

    this.cargandoSync = true;
    this.closeMobileMenu(); // Cerramos el menú para que vea la pantalla

    this.productoService.sincronizarDatosOffline().subscribe({
      next: (exito) => {
        this.cargandoSync = false;
        if (exito) {
          // ÉXITO: Usamos tu servicio con tipo 'success'
          this.notificationService.show('✅ Precios descargados correctamente. Modo Offline listo.', 'success');
        } else {
          // ERROR LÓGICO: Usamos tu servicio con tipo 'error'
          this.notificationService.show('⚠️ Hubo un problema al guardar. Verifica el espacio en tu celular.', 'error');
        }
      },
      error: () => {
        this.cargandoSync = false;
        // ERROR DE RED: Usamos tu servicio con tipo 'error'
        this.notificationService.show('❌ Error de conexión al intentar descargar.', 'error');
      }
    });
  }
}