import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, Routes, UrlMatcher } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { MainLayoutComponent } from './components/layout/main-layout/main-layout';
import { CatalogoPublicoComponent } from './components/catalogo-publico/catalogo-publico';
import { PublicLayoutComponent } from './components/layout/public-layout/public-layout';
import { HomeComponent } from './components/home/home';
import { ProductoPublicoComponent } from './components/producto-publico/producto-publico';

// /catalogo y /catalogo/manteles son la misma pantalla: así no se vuelve a armar al cambiar de categoría
const catalogo: UrlMatcher = (partes) => (partes[0]?.path === 'catalogo' && partes.length <= 2 ? { consumed: partes } : null);

// Los links que ya se compartieron (/catalogo?producto=62) abren la ficha nueva
const linkViejo = (ruta: ActivatedRouteSnapshot) => {
    const id = ruta.queryParamMap.get('producto');
    return !id || inject(Router).createUrlTree(['/producto', id], { queryParams: { opcion: id } });
};

export const routes: Routes = [
    // RUTAS PÚBLICAS
    {
    path: '',
    component: PublicLayoutComponent,
    children: [
      { path: '', component: HomeComponent, pathMatch: 'full' }, // La página principal
      { matcher: catalogo, component: CatalogoPublicoComponent, canActivate: [linkViejo] }, // El catálogo
      { path: 'producto/:id', component: ProductoPublicoComponent } // La ficha de un producto
    ]
    },

    // 1. LOGIN (Carga perezosa)
    { 
        path: 'login', 
        loadComponent: () => import('./components/login/login').then(m => m.LoginComponent) 
    },

    // 2. RUTAS PROTEGIDAS (Todas con Lazy Loading)
    { 
        path: 'admin', 
        component: MainLayoutComponent, // <--- ¡AQUÍ ESTÁ LA CLAVE! 
        canActivate: [authGuard],       // El guardián protege el acceso a todo este bloque
        children: [
            // Productos
            { path: 'productos', loadComponent: () => import('./components/producto-list/producto-list').then(m => m.ProductoList) },
            { path: 'productos/nuevo', loadComponent: () => import('./components/producto-form/producto-form').then(m => m.ProductoForm) },
            { path: 'productos/editar/:id', loadComponent: () => import('./components/producto-form/producto-form').then(m => m.ProductoForm) },

            { path: 'etiquetas', loadComponent: () => import('./components/etiquetas/etiquetas').then(m => m.EtiquetasComponent) },

            // Clientes (NUEVO)
            { path: 'clientes', loadComponent: () => import('./components/cliente-list/cliente-list').then(m => m.ClienteListComponent) },
            { path: 'clientes/nuevo', loadComponent: () => import('./components/cliente-form/cliente-form').then(m => m.ClienteFormComponent) },
            { path: 'clientes/editar/:id', loadComponent: () => import('./components/cliente-form/cliente-form').then(m => m.ClienteFormComponent) },

            // Herramientas
            { path: 'verificador', loadComponent: () => import('./components/verificador-precio/verificador-precio').then(m => m.VerificadorPrecio) },
            { path: 'cierre-caja', loadComponent: () => import('./components/cierre/cierre').then(m => m.CierreCajaComponent) },
            { path: 'historial-cierres', loadComponent: () => import('./components/cierre-historial/cierre-historial').then(m => m.CierreHistorialComponent) },
            { path: 'carga-camion', loadComponent: () => import('./components/carga-camion/carga-camion').then(m => m.CargaCamionComponent) },
            { path: 'nueva_venta', loadComponent: () => import('./components/nueva_venta/nueva-venta').then(m => m.NuevaVentaComponent) },

            // Ventas
            { path: 'ventas', loadComponent: () => import('./components/venta-list/venta-list').then(m => m.VentaListComponent) },
            { path: 'ventas/:id', loadComponent: () => import('./components/venta-detalle/venta-detalle').then(m => m.VentaDetalleComponent) },

            // Administración
            { path: 'control-stock', loadComponent: () => import('./components/control-stock/control-stock').then(m => m.ControlStockComponent) },
            { path: 'clasificaciones', loadComponent: () => import('./components/clasificaciones/clasificaciones').then(m => m.ClasificacionesComponent) },
            { path: 'configuracion', loadComponent: () => import('./components/configuracion/configuracion').then(m => m.ConfiguracionComponent) },
            // Estadísticas: una sola pantalla con pestañas (las direcciones viejas siguen funcionando)
            { path: 'estadisticas', loadComponent: () => import('./components/estadisticas-hub/estadisticas-hub').then(m => m.EstadisticasHubComponent) },
            { path: 'metricas', redirectTo: () => inject(Router).parseUrl('/admin/estadisticas?vista=hoy') },
            { path: 'reporte-productos', redirectTo: () => inject(Router).parseUrl('/admin/estadisticas?vista=productos') }

            
        ]
    },
    
    { path: '**', redirectTo: '' }
];