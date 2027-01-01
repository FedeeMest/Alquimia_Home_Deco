import { Component, inject, OnInit, ElementRef, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductoService } from '../../services/producto.service';
import { NotificationService } from '../../services/notification.service';
import { ConfiguracionService } from '../../services/configuracion.service';
import { NiimbotService } from '../../services/niimbot.service';
import { NiimbotConexionComponent } from '../niimbot-conexion/niimbot-conexion';
import { datosDeEtiqueta, dibujarEtiqueta, normalizarCopias } from '../../utils/etiqueta';
import { ImageCropperComponent, ImageCroppedEvent } from 'ngx-image-cropper';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { fotoCloudinary } from '../../utils/foto';
import { prepararFoto } from '../../utils/imagen';
import { normalizarTexto } from '../../utils/busqueda';
import { ClasificacionService, mensajeDeError, TipoLista } from '../../services/clasificacion.service';

@Component({
  selector: 'app-producto-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink, ImageCropperComponent, NiimbotConexionComponent],
  templateUrl: './producto-form.html',
  styleUrl: './producto-form.css',
})
export class ProductoForm implements OnInit {
  
  private fb = inject(FormBuilder);
  private productoService = inject(ProductoService);
  private notificationService = inject(NotificationService);
  private configService = inject(ConfiguracionService);
  private clasificaciones = inject(ClasificacionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  niimbot = inject(NiimbotService);
  private cd = inject(ChangeDetectorRef);
  private sanitizer = inject(DomSanitizer);

  // El canvas vive dentro del modal: se dibuja apenas el modal se abre
  private canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('etiquetaCanvas') set etiquetaCanvas(ref: ElementRef<HTMLCanvasElement> | undefined) {
    const esNuevo = ref && ref !== this.canvasRef;
    this.canvasRef = ref;
    if (esNuevo) this.actualizarVistaPrevia();
  }

  productoForm!: FormGroup;
  
  isEditMode = false;
  productId: number | null = null;
  loading = false;
  imagenCargando = false;

  // --- VARIABLES DEL RECORTADOR (CROPPER) ---
  imagenParaRecortar?: File;
  textoCarga = '';
  croppedImage: SafeUrl | string = '';
  croppedBlob: Blob | null | undefined = null;
  showCropperModal = false;

  // --- VARIABLES DE PREVIEW ---
  previewCosto: number = 0;
  previewPrecioBase: number = 0;
  previewEfectivo: number = 0;
  previewTarjeta: number = 0;
  previewTarjetaLocal: number = 0;

  // --- CATEGORÍA Y PROVEEDOR: se administran en "Categorías y proveedores" ---
  readonly listas = [
    { campo: 'categoria', tipo: 'categorias' as TipoLista, titulo: 'Categoría', elegir: 'Elegí una categoría', agregar: 'Nueva categoría' },
    { campo: 'proveedor', tipo: 'proveedores' as TipoLista, titulo: 'Proveedor', elegir: 'Elegí un proveedor', agregar: 'Nuevo proveedor' },
  ];
  opcionesLista: Record<string, string[]> = { categoria: [], proveedor: [] };
  agregandoEn: string | null = null;
  nombreNuevo = '';
  guardandoNuevo = false;

  tamanosDisponibles: string[] = [];
  
  tiposAjuste = ['DESCUENTO', 'RECARGO', 'NINGUNO'];

  showPrintModal = false;
  printConfig = {
    nombre: '',
    ganancia: 0,
    precioEfectivoCalculado: 0,
    copias: 1
  };

  ngOnInit(): void {
    this.initForm();
    this.suscribirCambios();
    this.cargarTamanosDisponibles();
    this.cargarListas();

    this.route.params.subscribe(params => {
      if (params['id']) {
        this.isEditMode = true;
        this.productId = +params['id'];
        this.cargarProducto(this.productId);
      } else {
        this.isEditMode = false;
        this.cargarValoresPorDefecto(); 
      }
    });
  }

  initForm() {
    this.productoForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      descripcion: [''],
      codigo_barra: [''],
      codigo_proveedor: [''],
      proveedor: ['', Validators.required],
      categoria: ['', Validators.required],
      grupo_variante: [''],
      tamano: [''],
      stock: [0, [Validators.required, Validators.min(0)]],
      stock_minimo: [1, [Validators.required, Validators.min(0)]],
      precio_compra: [null as number | null, [Validators.required, Validators.min(0)]],
      tiene_iva: [false],
      ganancia: [null as number | null, [Validators.required, Validators.min(0)]],
      
      ajuste_efectivo_tipo: ['DESCUENTO'],
      ajuste_efectivo_valor: [0],
      ajuste_tarjeta_tipo: ['RECARGO'],
      ajuste_tarjeta_valor: [0],
      ajuste_tarjeta_local_tipo: ['RECARGO'],
      ajuste_tarjeta_local_valor: [0],

      precio_venta_base: [{ value: 0, disabled: true }],
      precio_efectivo: [{ value: 0, disabled: true }],
      precio_tarjeta: [{ value: 0, disabled: true }],
      precio_tarjeta_local: [{ value: 0, disabled: true }],
      
      activo: [true],
      imagenUrl: [''],
      fotos: [[] as string[]],
      publicarEnWeb: [false]
    });
  }

  // ====================================================================
  //                      LÓGICA DEL RECORTADOR (CROPPER)
  // ====================================================================

  // 1. Una foto sola que no es cuadrada pasa por el recortador. Las cuadradas, o varias juntas, suben directo
  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = ''; // Para que se pueda volver a elegir el mismo archivo
    const libres = this.maxFotos - this.galeria.length;
    if (!archivos.length) return;
    if (archivos.length > libres) this.notificationService.show(`Entran ${this.maxFotos} fotos por producto: subimos las primeras ${libres}`, 'warning');
    const elegidos = archivos.slice(0, libres);

    if (elegidos.length === 1) {
      try {
        // Va completada con blanco: si no, el recortador rellena con negro lo que sobra
        const { archivo, yaEraCuadrada } = await prepararFoto(elegidos[0], true);
        if (!yaEraCuadrada) {
          this.imagenParaRecortar = archivo;
          this.showCropperModal = true;
          this.cd.detectChanges();
          return;
        }
      } catch {
        this.notificationService.show('No se pudo abrir esa imagen. Probá con un JPG o PNG', 'error');
        return;
      }
    }
    await this.subirFotos(elegidos);
  }

  // 2. Se dispara cada vez que el usuario mueve el cuadro de recorte
  imageCropped(event: ImageCroppedEvent) {
    if (event.objectUrl) {
      this.croppedImage = this.sanitizer.bypassSecurityTrustUrl(event.objectUrl);
    } else if (event.base64) {
      this.croppedImage = event.base64;
    }
    this.croppedBlob = event.blob;
  }

  cerrarCropper() {
    this.showCropperModal = false;
    this.imagenParaRecortar = undefined;
    this.croppedImage = '';
    this.croppedBlob = null;
  }

  // 3. Confirmar el recorte
  async subirImagenRecortada() {
    const recorte = this.croppedBlob;
    if (!recorte) return;
    this.cerrarCropper();
    await this.subirFotos([recorte]);
  }

  // Sube de a una, para conservar el orden en que se eligieron
  private async subirFotos(archivos: Blob[]) {
    this.imagenCargando = true;
    let fallaron = 0;
    for (const [i, original] of archivos.entries()) {
      this.textoCarga = archivos.length > 1 ? `Subiendo ${i + 1} de ${archivos.length}` : 'Subiendo';
      this.cd.detectChanges();
      try {
        const { archivo } = await prepararFoto(original);
        const { url } = await firstValueFrom(this.productoService.subirImagen(archivo));
        this.galeria = [...this.galeria, url];
      } catch (err) {
        console.error('Error al subir la foto:', err);
        fallaron++;
      }
    }
    this.imagenCargando = false;
    const bien = archivos.length - fallaron;
    if (fallaron) this.notificationService.show(`No se ${fallaron === 1 ? 'pudo subir 1 foto' : `pudieron subir ${fallaron} fotos`}. Probá de nuevo`, 'error');
    else this.notificationService.show(`${bien === 1 ? 'Foto subida. Guardá el producto para que quede' : `${bien} fotos subidas. Guardá el producto para que queden`}`, 'success');
    this.cd.detectChanges();
  }

  // ===== Galería: la primera es la portada =====
  readonly maxFotos = 10;
  fotosParaTodos = false;

  get galeria(): string[] {
    const { imagenUrl, fotos } = this.productoForm.getRawValue();
    return [imagenUrl, ...(fotos ?? [])].filter(Boolean);
  }

  set galeria(lista: string[]) {
    this.productoForm.patchValue({ imagenUrl: lista[0] ?? '', fotos: lista.slice(1) });
    this.productoForm.markAsDirty();
  }

  moverFoto(i: number, d: -1 | 1) {
    const g = this.galeria;
    [g[i], g[i + d]] = [g[i + d], g[i]];
    this.galeria = g;
  }

  hacerPortada(i: number) {
    const g = this.galeria;
    this.galeria = [g[i], ...g.filter((_, j) => j !== i)];
  }

  quitarFoto(i: number) {
    this.galeria = this.galeria.filter((_, j) => j !== i);
  }

  miniatura = (url: string) => fotoCloudinary(url, 300);

  // ====================================================================
  //                      LÓGICA DE PRECIOS Y FORMULARIO
  // ====================================================================

  cargarValoresPorDefecto() {
    this.configService.obtener().subscribe({
      next: (config) => {
        this.productoForm.patchValue({
          ajuste_efectivo_valor: config.porcentaje_efectivo,
          ajuste_tarjeta_valor: config.porcentaje_tarjeta,
          ajuste_tarjeta_local_valor: config.porcentaje_local,
          ajuste_efectivo_tipo: 'DESCUENTO',
          ajuste_tarjeta_tipo: 'RECARGO',
          ajuste_tarjeta_local_tipo: 'RECARGO',
          tiene_iva: false,
          ganancia: null // vacío: así se nota que falta completarlo
        });
        this.calcularPrecios(); 
      },
      error: (err) => console.error('Error config', err)
    });
  }

  suscribirCambios() {
    this.productoForm.valueChanges.subscribe(() => {
       this.calcularPrecios();
    });
  }

  calcularPrecios() {
    const form = this.productoForm.getRawValue();

    let costo = Number(form.precio_compra) || 0;
    if (form.tiene_iva) {
      costo = costo * 1.21;
    }

    const gananciaPorcentaje = Number(form.ganancia) || 0;
    const porcentajeDecimal = gananciaPorcentaje / 100;
    
    let precioBase = 0;
    if (porcentajeDecimal >= 1) {
      precioBase = costo * 2; 
    } else {
      precioBase = costo / (1 - porcentajeDecimal);
    }
    
    precioBase = this.redondearComoExcel(precioBase);

    const pEfectivo = this.aplicarRegla(precioBase, form.ajuste_efectivo_tipo, Number(form.ajuste_efectivo_valor));
    const pTarjeta = this.aplicarRegla(precioBase, form.ajuste_tarjeta_tipo, Number(form.ajuste_tarjeta_valor));
    const pLocal = this.aplicarRegla(precioBase, form.ajuste_tarjeta_local_tipo, Number(form.ajuste_tarjeta_local_valor));

    this.previewCosto = costo;
    this.previewPrecioBase = precioBase;
    this.previewEfectivo = pEfectivo;
    this.previewTarjeta = pTarjeta;
    this.previewTarjetaLocal = pLocal;

    this.productoForm.patchValue({
      precio_venta_base: precioBase,
      precio_efectivo: pEfectivo,
      precio_tarjeta: pTarjeta,
      precio_tarjeta_local: pLocal
    }, { emitEvent: false });
  }

  aplicarRegla(base: number, tipo: string, valor: number): number {
    if (!valor) return base;
    let resultado = base;
    if (tipo === 'DESCUENTO') resultado = base * (1 - valor / 100);
    if (tipo === 'RECARGO') resultado = base * (1 + valor / 100);
    
    return this.redondearComoExcel(resultado);
  }

  redondearComoExcel(valor: number): number {
    return Math.ceil(valor / 1000) * 1000;
  }

  cargarProducto(id: number) {
    this.loading = true;
    this.productoService.getOne(id).subscribe({
      next: (producto) => {
        const productoData = {
            ...producto,
            descripcion: producto.descripcion || '',
            fotos: producto.fotos ?? []
        };
        this.productoForm.patchValue(productoData);
        this.listas.forEach(({ campo }) => this.acomodar(campo));
        this.calcularPrecios(); 
        this.loading = false;
      },
      error: (err) => {
        this.notificationService.show('Error al cargar producto', 'error');
        this.loading = false;
        this.router.navigate(['/admin/productos']);
      }
    });
  }

  // ===== Categoría y proveedor =====
  private cargarListas() {
    for (const { campo, tipo, titulo } of this.listas) {
      this.clasificaciones.obtener(tipo).subscribe({
        next: (lista) => {
          this.opcionesLista[campo] = lista.map((c) => c.nombre);
          this.acomodar(campo);
          this.cd.detectChanges();
        },
        error: () => this.notificationService.show(`No se pudieron cargar las opciones de ${titulo}. Actualizá la página`, 'error'),
      });
    }
  }

  /** Deja elegido el valor del producto, aunque esté escrito distinto o ya no figure en la lista */
  private acomodar(campo: string) {
    const control = this.productoForm.get(campo)!;
    if (!control.value) return;
    const buscado = normalizarTexto(control.value);
    const igual = this.opcionesLista[campo].find((n) => normalizarTexto(n) === buscado);
    if (!igual) this.opcionesLista[campo] = [control.value, ...this.opcionesLista[campo]];
    else if (igual !== control.value) control.setValue(igual);
  }

  abrirNuevo(campo: string) {
    this.agregandoEn = campo;
    this.nombreNuevo = '';
    setTimeout(() => document.getElementById('nuevo-' + campo)?.focus());
  }

  async agregarALista({ campo, tipo }: { campo: string; tipo: TipoLista }) {
    const nombre = this.nombreNuevo.trim();
    if (!nombre || this.guardandoNuevo) return;
    // Si ya está, se elige esa en vez de avisar que está repetida
    let elegido = this.opcionesLista[campo].find((n) => normalizarTexto(n) === normalizarTexto(nombre));
    if (!elegido) {
      this.guardandoNuevo = true;
      try {
        elegido = (await firstValueFrom(this.clasificaciones.crear(tipo, nombre))).nombre;
        this.opcionesLista[campo] = [...this.opcionesLista[campo], elegido].sort((a, b) => a.localeCompare(b, 'es'));
      } catch (e) {
        this.notificationService.show(mensajeDeError(e), 'error');
        return;
      } finally {
        this.guardandoNuevo = false;
        this.cd.detectChanges();
      }
    }
    this.agregandoEn = null;
    this.productoForm.get(campo)!.setValue(elegido);
    this.productoForm.get(campo)!.markAsDirty();
    this.cd.detectChanges();
  }

  // ===== Ayudas del formulario =====
  codigosUsados = new Map<string, string>();
  proximoCodigoLibre: string | null = null;

  private readonly nombresCampos: Record<string, string> = {
    nombre: 'Nombre', proveedor: 'Proveedor', categoria: 'Categoría',
    precio_compra: 'Precio de compra', ganancia: '% Ganancia', stock: 'Stock', stock_minimo: 'Alerta mínimo',
  };

  /** Nombre del producto que ya usa el código escrito (o null si está libre) */
  get codigoRepetido(): string | null {
    const codigo = String(this.productoForm?.get('codigo_barra')?.value ?? '').trim();
    return codigo ? this.codigosUsados.get(codigo) ?? null : null;
  }

  usarCodigoLibre() {
    if (!this.proximoCodigoLibre) return;
    this.productoForm.get('codigo_barra')?.setValue(this.proximoCodigoLibre);
    this.productoForm.get('codigo_barra')?.markAsDirty();
  }

  campoInvalido(campo: string): boolean {
    const c = this.productoForm.get(campo);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  guardarProducto() {
    if (this.productoForm.invalid) {
      this.productoForm.markAllAsTouched();
      const faltan = Object.keys(this.nombresCampos).filter(k => this.productoForm.get(k)?.invalid).map(k => this.nombresCampos[k]);
      this.notificationService.show(`Revisá: ${faltan.join(', ') || 'los campos marcados en rojo'}`, 'error');
      // Lleva la pantalla al primer campo con error
      setTimeout(() => {
        const primero = document.querySelector('form .ng-invalid[formControlName]') as HTMLElement | null;
        primero?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        primero?.focus({ preventScroll: true });
      });
      return;
    }
    if (this.codigoRepetido) {
      this.notificationService.show(`El código ya lo usa "${this.codigoRepetido}"`, 'error');
      return;
    }

    this.loading = true;
    const productoData = {
      ...this.productoForm.getRawValue(),
      fotos_para_todos: this.fotosParaTodos && !!this.productoForm.value.grupo_variante?.trim()
    };
    const conFotos = (res: any) => res?.tamanosActualizados ? `. Fotos copiadas a ${res.tamanosActualizados} ${res.tamanosActualizados === 1 ? 'tamaño' : 'tamaños'} más` : '';

    if (this.isEditMode && this.productId) {
      this.productoService.update(this.productId, productoData).subscribe({
        next: (res) => {
          this.notificationService.show('Producto actualizado' + conFotos(res), 'success');
          this.router.navigate(['/admin/productos']);
        },
        error: () => {
          this.notificationService.show('Error al actualizar', 'error');
          this.loading = false;
        }
      });
    } else {
      this.productoService.create(productoData).subscribe({
        next: (res) => {
          this.notificationService.show('Producto creado' + conFotos(res), 'success');
          this.router.navigate(['/admin/productos']);
        },
        error: () => {
          this.notificationService.show('Error al crear', 'error');
          this.loading = false;
        }
      });
    }
  }

  // ====================================================================
  //                      LÓGICA DE IMPRESIÓN
  // ====================================================================

  abrirModalImpresion() {
    const form = this.productoForm.getRawValue();
    this.printConfig.nombre = form.nombre;
    this.printConfig.ganancia = form.ganancia;
    this.printConfig.copias = 1;
    this.calcularPrecioImpresion();
    this.showPrintModal = true;
  }

  cerrarModalImpresion() {
    this.showPrintModal = false;
  }

  calcularPrecioImpresion() {
    const form = this.productoForm.getRawValue();
    
    let costo = Number(form.precio_compra) || 0;
    if (form.tiene_iva) {
      costo = costo * 1.21;
    }

    const gananciaNum = Number(this.printConfig.ganancia) || 0;
    const porcentaje = gananciaNum / 100;
    
    let precioBaseCalculado = 0;
    
    if (porcentaje >= 1) {
      precioBaseCalculado = costo * 2; 
    } else {
      precioBaseCalculado = costo / (1 - porcentaje);
    }
    
    const precioBase = this.redondearComoExcel(precioBaseCalculado);

    this.printConfig.precioEfectivoCalculado = this.aplicarRegla(
      precioBase, 
      form.ajuste_efectivo_tipo || 'DESCUENTO', 
      Number(form.ajuste_efectivo_valor) || 0
    );
    this.actualizarVistaPrevia();
  }

  private get datosEtiqueta() {
    return datosDeEtiqueta(
      { ...this.productoForm.getRawValue(), nombre: this.printConfig.nombre },
      this.niimbot.mostrarPrecio() ? this.printConfig.precioEfectivoCalculado : null
    );
  }

  cambiarMostrarPrecio(mostrar: boolean) {
    this.niimbot.cambiarMostrarPrecio(mostrar);
    this.actualizarVistaPrevia();
  }

  actualizarVistaPrevia() {
    if (this.canvasRef) dibujarEtiqueta(this.canvasRef.nativeElement, this.datosEtiqueta);
  }

  async imprimirEtiqueta() {
    const copias = normalizarCopias(this.printConfig.copias);
    this.printConfig.copias = copias;

    if (await this.niimbot.imprimir([{ datos: this.datosEtiqueta, copias }])) {
      this.notificationService.show(copias === 1 ? '¡Etiqueta impresa!' : `¡${copias} etiquetas impresas!`, 'success');
      this.cerrarModalImpresion();
      this.cd.markForCheck();
    }
  }

  private cargarTamanosDisponibles() {
  this.productoService.getAll('', true, 1, 5000).subscribe({
    next: (resp) => {
      const set = new Set<string>();
      const codigos = new Map<string, string>();
      let maximo = 0;
      resp.data.forEach((p: any) => {
        if (p.tamano && p.tamano.trim()) set.add(p.tamano.trim());
        const codigo = String(p.codigo_barra ?? '').trim();
        if (codigo && p.id !== this.productId) {
          codigos.set(codigo, p.nombre);
          // Solo códigos internos cortos (hasta 6 dígitos): los de fábrica (EAN de 13) no cuentan
          if (/^\d{1,6}$/.test(codigo)) maximo = Math.max(maximo, Number(codigo));
        }
      });
      this.codigosUsados = codigos;
      this.proximoCodigoLibre = maximo > 0 ? String(maximo + 1) : null;
      this.cd.markForCheck();
      this.tamanosDisponibles = Array.from(set).sort((a, b) => {
        const pa = this.parseTamano(a);
        const pb = this.parseTamano(b);
        return pa.ancho !== pb.ancho ? pa.ancho - pb.ancho : pa.area - pb.area;
      });
    },
    error: (err) => console.error('Error cargando tamaños disponibles', err)
  });
}

private parseTamano(tamano: string): { ancho: number; area: number } {
  const numeros = tamano.match(/\d+[.,]?\d*/g);
  if (!numeros || numeros.length === 0) return { ancho: 0, area: 0 };
  const valores = numeros.map(n => parseFloat(n.replace(',', '.')));
  const ancho = valores[0] || 0;
  const alto = valores[1] !== undefined ? valores[1] : ancho;
  return { ancho, area: ancho * alto };
}
}
// import { Component, inject, OnInit, ElementRef, ViewChild, ChangeDetectorRef, NgZone } from '@angular/core';
// import { CommonModule } from '@angular/common';
// import { HttpClient } from '@angular/common/http';
// import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
// import { ActivatedRoute, Router, RouterLink } from '@angular/router';
// import { ProductoService } from '../../services/producto.service';
// import { NotificationService } from '../../services/notification.service';
// import { ConfiguracionService } from '../../services/configuracion.service';
// import { ImageCropperComponent, ImageCroppedEvent } from 'ngx-image-cropper';
// import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

// @Component({
//   selector: 'app-producto-form',
//   standalone: true,
//   imports: [CommonModule, ReactiveFormsModule,FormsModule, RouterLink, ImageCropperComponent],
//   templateUrl: './producto-form.html',
//   styleUrl: './producto-form.css',
// })
// export class ProductoForm implements OnInit {
  
//   private fb = inject(FormBuilder);
//   private productoService = inject(ProductoService);
//   private notificationService = inject(NotificationService);
//   private configService = inject(ConfiguracionService);
//   private router = inject(Router);
//   private route = inject(ActivatedRoute);
//   private http = inject(HttpClient);
//   private cd = inject(ChangeDetectorRef);
//   private ngZone = inject(NgZone);
//   private sanitizer = inject(DomSanitizer);

//   @ViewChild('etiquetaCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

//   // Variable del formulario (En el HTML se llamaba 'form', aquí unificamos a 'productoForm')
//   productoForm!: FormGroup;
  
//   isEditMode = false;
//   productId: number | null = null;
//   loading = false;
//   imagenCargando = false;

//   imageChangedEvent: any = '';
//   croppedImage: SafeUrl | string = '';
//   croppedBlob: Blob | null | undefined = null;
//   showCropperModal = false;
  

//   // --- VARIABLES QUE FALTABAN PARA EL HTML ---
//   previewCosto: number = 0;
//   previewPrecioBase: number = 0;
//   previewEfectivo: number = 0;
//   previewTarjeta: number = 0;
//   previewTarjetaLocal: number = 0;

//   // Dentro de la clase ProductoForm...

// categorias = [
//   'Vasos',
//   'Copas',
//   'Tazas',
//   'Copetineros',
//   'Tortera',
//   'Jarras',
//   'Compoteras',
//   'Ensaladeras',
//   'Jarrones/Floreros',
//   'Borlas',
//   'Accesorio de Mesa',
//   'Almohadones',
//   'Mantas',
//   'Manteles',
//   'Caminos', 
//   'Decoración',
//   'Difusores / Aromas',
//   'Ceramica',
//   'Jardín',
//   'Contenedores',
//   'Aromatizador',
//   'Difusores',
//   'Otros'
// ];

// proveedoresFrecuentes = [
//   'ALLEGRA',
//   'ALQUIMIA',
//   'AMBER CANDLES',
//   'BLUME',
//   'BORLAS CHIC',
//   'BOTON',
//   'BRODERI',
//   'CURA TE ALMA',
//   'ELSATA',
//   'JUNKO SRL',
//   'LUMME',
//   'ORAKKE',
//   'PAQUE & COCO',
//   'PETRIS SRL'
// ];
//   tiposAjuste = ['DESCUENTO', 'RECARGO', 'NINGUNO'];

//   showPrintModal = false;
//   printConfig = {
//     nombre: '',
//     ganancia: 0,
//     precioEfectivoCalculado: 0
//   };

//   ngOnInit(): void {
//     this.initForm();
//     this.suscribirCambios();

//     this.route.params.subscribe(params => {
//       if (params['id']) {
//         this.isEditMode = true;
//         this.productId = +params['id'];
//         this.cargarProducto(this.productId);
//       } else {
//         this.isEditMode = false;
//         this.cargarValoresPorDefecto(); 
//       }
//     });
//   }


//   // --- 2. SE EJECUTA MIENTRAS EL USUARIO MUEVE EL CUADRO DE RECORTE ---
//   imageCropped(event: ImageCroppedEvent) {
//     // Angular requiere "sanitizar" la URL temporal para evitar alertas de seguridad
//     if (event.objectUrl) {
//       this.croppedImage = this.sanitizer.bypassSecurityTrustUrl(event.objectUrl);
//     } else if (event.base64) {
//       this.croppedImage = event.base64;
//     }
//     this.croppedBlob = event.blob;
//   }

//   cerrarCropper() {
//     this.showCropperModal = false;
//     this.imageChangedEvent = '';
//     this.croppedImage = '';
//     this.croppedBlob = null;
//   }

//   // --- 3. SUBIMOS LA IMAGEN CUANDO EL USUARIO DA "ACEPTAR" ---
//   subirImagenRecortada() {
//     if (!this.croppedBlob) return;
    
//     this.cerrarCropper();

//     this.ngZone.run(() => {
//       this.imagenCargando = true;
//       this.cd.detectChanges();
//     });

//     // Convertimos el "Blob" recortado en un Archivo real para tu backend
//     const file = new File([this.croppedBlob], 'producto_optimizado.jpg', { type: 'image/jpeg' });

//     this.productoService.subirImagen(file).subscribe({
//       next: (res) => {
//         setTimeout(() => {
//           this.productoForm.patchValue({ imagenUrl: res.url });
//           this.imagenCargando = false;
//           this.notificationService.show('Fotografía recortada y subida con éxito', 'success');
//           this.cd.detectChanges(); 
//         }, 0);
//       },
//       error: (err) => {
//         setTimeout(() => {
//           console.error('Error Cloudinary:', err);
//           this.imagenCargando = false;
//           this.notificationService.show('Error al subir la imagen', 'error');
//           this.cd.detectChanges();
//         }, 0);
//       }
//     });
//   }

//   cargarValoresPorDefecto() {
//     this.configService.obtener().subscribe({
//       next: (config) => {
//         this.productoForm.patchValue({
//           ajuste_efectivo_valor: config.porcentaje_efectivo,
//           ajuste_tarjeta_valor: config.porcentaje_tarjeta,
//           ajuste_tarjeta_local_valor: config.porcentaje_local,
//           ajuste_efectivo_tipo: 'DESCUENTO',
//           ajuste_tarjeta_tipo: 'RECARGO',
//           ajuste_tarjeta_local_tipo: 'RECARGO',
//           tiene_iva: false,
//           ganancia: 0
//         });
//         // IMPORTANTE: Recalcular para que se llenen los previews
//         this.calcularPrecios(); 
//       },
//       error: (err) => console.error('Error config', err)
//     });
//   }

//   initForm() {
//     this.productoForm = this.fb.group({
//       nombre: ['', [Validators.required, Validators.minLength(3)]],
//       descripcion: [''],
//       codigo_barra: [''],
//       codigo_proveedor: [''],
//       proveedor: ['', Validators.required],
//       categoria: ['', Validators.required],
//       stock: [0, [Validators.required, Validators.min(0)]],
//       stock_minimo: [1, [Validators.required, Validators.min(0)]],
//       precio_compra: [0, [Validators.required, Validators.min(0)]],
//       tiene_iva: [false],
//       ganancia: [0, [Validators.required, Validators.min(0)]],
      
//       ajuste_efectivo_tipo: ['DESCUENTO'],
//       ajuste_efectivo_valor: [0],
//       ajuste_tarjeta_tipo: ['RECARGO'],
//       ajuste_tarjeta_valor: [0],
//       ajuste_tarjeta_local_tipo: ['RECARGO'],
//       ajuste_tarjeta_local_valor: [0],

//       precio_venta_base: [{ value: 0, disabled: true }],
//       precio_efectivo: [{ value: 0, disabled: true }],
//       precio_tarjeta: [{ value: 0, disabled: true }],
//       precio_tarjeta_local: [{ value: 0, disabled: true }],
      
//       activo: [true],
//       imagenUrl: [''],
//       publicarEnWeb: [false]
//     });
//   }
//   // --- NUEVA FUNCIÓN DE SUBIDA BLINDADA DEFINITIVA ---
//   onFileSelected(event: any) {
//     const file: File = event.target.files[0];
//     if (!file) return;

//     // 1. Iniciamos la carga forzando la sincronización visual inmediata
//     this.ngZone.run(() => {
//       this.imagenCargando = true;
//       this.cd.detectChanges(); // Dibuja el botón "Subiendo..."
//     });

//     // 2. Llamada asíncrona al backend
//     this.productoService.subirImagen(file).subscribe({
//       next: (res) => {
//         // 3. LA MAGIA: setTimeout a 0 ms lo convierte en una "Macro-tarea"
//         // Esto es 100% infalible contra el congelamiento del explorador de archivos
//         setTimeout(() => {
//           this.productoForm.patchValue({ imagenUrl: res.url });
//           this.imagenCargando = false;
//           this.notificationService.show('Imagen subida y optimizada con éxito', 'success');
          
//           // 4. Orden explícita al componente para que dibuje la foto y libere el botón
//           this.cd.detectChanges(); 
//         }, 0);
//       },
//       error: (err) => {
//         setTimeout(() => {
//           console.error('Error Cloudinary:', err);
//           this.imagenCargando = false;
//           this.notificationService.show('Error al subir la imagen', 'error');
//           this.cd.detectChanges();
//         }, 0);
//       }
//     });

//     // 5. Vaciamos el input nativo. Esto permite que el evento (change) 
//     // vuelva a funcionar si el usuario vuelve a seleccionar el mismo archivo.
//     event.target.value = '';
//   }



//   suscribirCambios() {
//     this.productoForm.valueChanges.subscribe(() => {
//        this.calcularPrecios();
//     });
//   }

//   calcularPrecios() {
//     const form = this.productoForm.getRawValue();

//     // 1. Calcular Costo
//     let costo = Number(form.precio_compra) || 0;
//     if (form.tiene_iva) {
//       costo = costo * 1.21;
//     }

//     // 2. Calcular Base (CORREGIDO: Usar Margen / División)
//     const gananciaPorcentaje = Number(form.ganancia) || 0;
//     const porcentajeDecimal = gananciaPorcentaje / 100;
    
//     let precioBase = 0;
    
//     // Fórmula Excel: Costo / (1 - %Ganancia)
//     if (porcentajeDecimal >= 1) {
//       precioBase = costo * 2; // Protección
//     } else {
//       precioBase = costo / (1 - porcentajeDecimal);
//     }
    
//     // APLICAR REDONDEO EXCEL AL PRECIO BASE
//     precioBase = this.redondearComoExcel(precioBase);

//     // 3. Calcular Finales (Usando la nueva base redondeada)
//     const pEfectivo = this.aplicarRegla(precioBase, form.ajuste_efectivo_tipo, Number(form.ajuste_efectivo_valor));
//     const pTarjeta = this.aplicarRegla(precioBase, form.ajuste_tarjeta_tipo, Number(form.ajuste_tarjeta_valor));
//     const pLocal = this.aplicarRegla(precioBase, form.ajuste_tarjeta_local_tipo, Number(form.ajuste_tarjeta_local_valor));

//     // --- ACTUALIZAMOS LAS VARIABLES VISUALES (PREVIEWS) ---
//     this.previewCosto = costo;
//     this.previewPrecioBase = precioBase;
//     this.previewEfectivo = pEfectivo;
//     this.previewTarjeta = pTarjeta;
//     this.previewTarjetaLocal = pLocal;

//     // 4. Actualizar Formulario
//     this.productoForm.patchValue({
//       precio_venta_base: precioBase,
//       precio_efectivo: pEfectivo,
//       precio_tarjeta: pTarjeta,
//       precio_tarjeta_local: pLocal
//     }, { emitEvent: false });
//   }

//   aplicarRegla(base: number, tipo: string, valor: number): number {
//     if (!valor) return base;
//     let resultado = base;
//     if (tipo === 'DESCUENTO') resultado = base * (1 - valor / 100);
//     if (tipo === 'RECARGO') resultado = base * (1 + valor / 100);
    
//     return this.redondearComoExcel(resultado);
//   }

//   // NUEVA FUNCIÓN DE REDONDEO (Reemplaza a la anterior 'redondear')
//   redondearComoExcel(valor: number): number {
//     // Redondea hacia arriba al mil más cercano
//     return Math.ceil(valor / 1000) * 1000;
//   }

//   cargarProducto(id: number) {
//     this.loading = true;
//     this.productoService.getOne(id).subscribe({
//       next: (producto) => {
//         const productoData = {
//             ...producto,
//             descripcion: producto.descripcion || '' // <--- Asignamos la descripción aquí
//         };
//         this.productoForm.patchValue(productoData);
//         this.calcularPrecios(); // Recalcula las previews con los datos cargados
//         this.loading = false;
//       },
//       error: (err) => {
//         this.notificationService.show('Error al cargar producto', 'error');
//         this.loading = false;
//         this.router.navigate(['/admin/productos']);
//       }
//     });
//   }

//   guardarProducto() {
//     if (this.productoForm.invalid) {
//       this.productoForm.markAllAsTouched();
//       this.notificationService.show('Completa los campos requeridos', 'error');
//       return;
//     }

//     this.loading = true;
//     const productoData = this.productoForm.getRawValue();

//     if (this.isEditMode && this.productId) {
//       this.productoService.update(this.productId, productoData).subscribe({
//         next: () => {
//           this.notificationService.show('Producto actualizado', 'success');
//           this.router.navigate(['/admin/productos']);
//         },
//         error: () => {
//           this.notificationService.show('Error al actualizar', 'error');
//           this.loading = false;
//         }
//       });
//     } else {
//       this.productoService.create(productoData).subscribe({
//         next: () => {
//           this.notificationService.show('Producto creado', 'success');
//           this.router.navigate(['/admin/productos']);
//         },
//         error: () => {
//           this.notificationService.show('Error al crear', 'error');
//           this.loading = false;
//         }
//       });
//     }
//   }

//   abrirModalImpresion() {
//     const form = this.productoForm.getRawValue();
//     this.printConfig.nombre = form.nombre;
//     this.printConfig.ganancia = form.ganancia;
//     this.calcularPrecioImpresion();
//     this.showPrintModal = true;
//   }

//   cerrarModalImpresion() {
//     this.showPrintModal = false;
//   }

//   calcularPrecioImpresion() {
//     const form = this.productoForm.getRawValue();
    
//     let costo = Number(form.precio_compra) || 0;
//     if (form.tiene_iva) {
//       costo = costo * 1.21;
//     }

//     const gananciaNum = Number(this.printConfig.ganancia) || 0;
//     const porcentaje = gananciaNum / 100;
    
//     let precioBaseCalculado = 0;
    
//     if (porcentaje >= 1) {
//       precioBaseCalculado = costo * 2; 
//     } else {
//       precioBaseCalculado = costo / (1 - porcentaje);
//     }
    
//     const precioBase = this.redondearComoExcel(precioBaseCalculado);

//     this.printConfig.precioEfectivoCalculado = this.aplicarRegla(
//       precioBase, 
//       form.ajuste_efectivo_tipo || 'DESCUENTO', 
//       Number(form.ajuste_efectivo_valor) || 0
//     );
//   }

//   imprimirEtiqueta() {
//     // 1. Obtenemos los valores que el usuario ve en el modal
//     const nombreEtiqueta = this.printConfig.nombre;
//     const precioEtiqueta = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(this.printConfig.precioEfectivoCalculado);
//     const codigoEtiqueta = this.productoForm.get('codigo_barra')?.value || this.productoForm.get('codigo_proveedor')?.value || 'S/C';

//     // 2. Preparamos el canvas
//     const canvas = this.canvasRef.nativeElement;
//     const ctx = canvas.getContext('2d');
//     if (!ctx) return;

//     // Dibujamos fondo blanco
//     ctx.fillStyle = 'white';
//     ctx.fillRect(0, 0, canvas.width, canvas.height);

//     // 3. Recreamos tu diseño del CSS pero en Canvas (Tinta negra)
//     ctx.fillStyle = 'black';

//     // Código (Arriba, chiquito)
//     ctx.font = '16px monospace';
//     ctx.textAlign = 'center';
//     ctx.fillText('Cód: ' + codigoEtiqueta, canvas.width / 2, 40);

//     // Nombre (Centro, bold. Si es largo, lo cortamos rudimentariamente por ahora)
//     ctx.font = 'bold 24px Arial';
//     // Mantenemos solo los primeros 30 caracteres para que no desborde
//     const nombreCorto = nombreEtiqueta.length > 30 ? nombreEtiqueta.substring(0, 30) + '...' : nombreEtiqueta;
//     ctx.fillText(nombreCorto, canvas.width / 2, 100);

//     // Precio (Abajo, muy grande)
//     ctx.font = '900 48px Arial';
//     ctx.fillText(precioEtiqueta, canvas.width / 2, 180);

//     // 4. Convertimos a imagen Base64
//     const imagenBase64 = canvas.toDataURL('image/png').split(',')[1];

//     // 5. Enviamos la imagen al script de Python local
//     this.notificationService.show('Enviando a la impresora...', 'success');
    
//     this.http.post('http://localhost:5000/imprimir', { imagen: imagenBase64 })
//       .subscribe({
//         next: () => {
//           this.notificationService.show('¡Etiqueta impresa con éxito!', 'success');
//           this.cerrarModalImpresion(); // Cerramos el modal solo si se imprimió bien
//         },
//         error: (err) => {
//           console.error(err);
//           this.notificationService.show('Error: Verificá que el script de impresión esté abierto y la impresora conectada por USB.', 'error');
//         }
//       });
//   }

// }
