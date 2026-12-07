import { Component, ElementRef, ViewChild, inject, AfterViewInit, ChangeDetectorRef, OnInit, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConfiguracionService } from '../../services/configuracion.service';
import { Subscription } from 'rxjs';
import { buscarPorCodigo } from '../../utils/busqueda';
import { ProductoService } from '../../services/producto.service';
import { Producto } from '../../Interfaces/producto.interface';
import { ZXingScannerModule } from '@zxing/ngx-scanner';
import { BarcodeFormat } from '@zxing/library';


@Component({
  selector: 'app-verificador-precio',
  imports: [CommonModule, FormsModule, ZXingScannerModule],
  templateUrl: './verificador-precio.html',
  styleUrl: './verificador-precio.css',
})
export class VerificadorPrecio implements OnInit, AfterViewInit {
  private productoService = inject(ProductoService);
  private cd = inject(ChangeDetectorRef);
  private configuracionService = inject(ConfiguracionService);

  @ViewChild('scanInput') scanInput!: ElementRef;

  codigoLeido: string = '';
  producto?: Producto;
  resultados: Producto[] = []; // Cuando hay más de una coincidencia
  private consultaActual?: Subscription;
  mensaje: string = 'Escanea un código para ver el precio';
  buscando = false;
  error = false;
  esModoOffline: boolean = false;
  
  // Nueva variable para controlar si el teclado virtual debe abrirse
  tecladoManual = false;

  recargoLocal: number = 0;   
  recargoTarjeta: number = 0; 
  descuentoEfectivo: number = 0;

  mostrarCamara = false;
  formatosAdmitidos = [
    BarcodeFormat.EAN_13, 
    BarcodeFormat.EAN_8, 
    BarcodeFormat.CODE_128, 
    BarcodeFormat.QR_CODE
  ];

  ngOnInit() {
    this.cargarConfiguracion();
  }

  cargarConfiguracion() {
    this.configuracionService.obtener().subscribe({
      next: (config: any) => {
        if (config) {
          this.recargoLocal = config.porcentaje_local || 0; 
          this.recargoTarjeta = config.porcentaje_tarjeta || 0;
          this.descuentoEfectivo = config.porcentaje_efectivo || 0;
        }
      },
      error: (err) => console.error('Error cargando porcentajes', err)
    });
  }

  ngAfterViewInit() {
    this.enfocarInput();
  }

  mantenerFoco() {
    this.enfocarInput();
  }
  
  toggleCamara() {
    this.mostrarCamara = !this.mostrarCamara;
    this.mensaje = this.mostrarCamara ? 'Apuntá al código...' : 'Escanea un código para ver el precio';
    
    if (this.mostrarCamara) {
      this.producto = undefined;
    } else {
      setTimeout(() => this.enfocarInput(), 100);
    }
  }

  // Nueva función para alternar entre teclado manual y modo escáner
  toggleTeclado() {
    this.tecladoManual = !this.tecladoManual;
    // Forzamos el foco y un pequeño delay para que el navegador detecte el cambio de inputmode
    setTimeout(() => this.enfocarInput(), 50);
  }

  onCodigoEscaneado(codigo: string) {
    this.codigoLeido = codigo;
    this.mostrarCamara = false; 
    this.buscar(); 
  }

  private enfocarInput() {
    this.scanInput?.nativeElement.focus();
  }

  buscar() {
    // 1. Siempre limpiar espacios extra del lector láser
    const codigoLimpio = (this.codigoLeido || '').trim();
    if (!codigoLimpio) return;

    this.tecladoManual = false;
    this.buscando = true;
    this.error = false;
    this.producto = undefined; 
    this.resultados = [];
    this.mensaje = 'Buscando...';
    this.codigoLeido = ''; // Limpiamos input para el siguiente

    // 2. Búsqueda DIRECTA y EXACTA por código de barras
    this.consultaActual?.unsubscribe(); // Si se escanea rápido, vale solo el último
    this.consultaActual = this.productoService.getByBarcode(codigoLimpio).subscribe({
      next: (resp) => {
        this.esModoOffline = false;
        this.elegirProducto(resp.data);
      },
      error: (err) => {
        // 404: hay conexión pero no es un código de barras. Se busca por nombre o código de proveedor
        if (err.status === 404) this.buscarPorTexto(codigoLimpio);
        else this.buscarOffline(codigoLimpio);
      }
    });
  }

  private buscarPorTexto(texto: string) {
    this.consultaActual = this.productoService.getAll(texto, true, 1, 20).subscribe({
      next: (resp) => {
        this.esModoOffline = false;
        this.mostrarResultados(resp.data, texto);
      },
      error: () => this.buscarOffline(texto)
    });
  }

  private buscarOffline(texto: string) {
    this.esModoOffline = true;
    this.productoService.getAllOffline(texto).subscribe(resp => this.mostrarResultados(resp.data, texto));
  }

  private mostrarResultados(productos: Producto[], texto: string) {
    const exacto = buscarPorCodigo(productos, texto);
    // Un código a medias no alcanza para mostrar un precio: se deja elegir
    const unico = productos.length === 1 && !/^\d+$/.test(texto) ? productos[0] : undefined;

    if (exacto || unico) {
      this.elegirProducto((exacto || unico)!);
      return;
    }
    this.resultados = productos.slice(0, 20);
    this.error = productos.length === 0;
    this.mensaje = this.error ? 'Producto no encontrado' : 'Elegí el producto:';
    this.finalizarBusqueda();
  }

  elegirProducto(producto: Producto) {
    this.producto = producto;
    this.resultados = [];
    this.mensaje = '';
    this.error = false;
    this.finalizarBusqueda();
  }

  private finalizarBusqueda() {
    this.buscando = false;
    this.cd.detectChanges();
    setTimeout(() => this.enfocarInput(), 100);
  }


}