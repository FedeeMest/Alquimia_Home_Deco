import { Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProductoService } from '../../services/producto.service';
import { NotificationService } from '../../services/notification.service';
import { NiimbotService } from '../../services/niimbot.service';
import { NiimbotConexionComponent } from '../niimbot-conexion/niimbot-conexion';
import { Producto } from '../../Interfaces/producto.interface';
import { buscarPorCodigo, filtrarProductos, prepararConsulta } from '../../utils/busqueda';
import { MAX_COPIAS, datosDeEtiqueta, normalizarCopias } from '../../utils/etiqueta';

interface ItemEtiqueta {
  id: number;
  producto: Producto;
  precio: number;
}

const FILAS_POR_TANDA = 100;

@Component({
  selector: 'app-etiquetas',
  standalone: true,
  imports: [CommonModule, NiimbotConexionComponent],
  templateUrl: './etiquetas.html',
})
export class EtiquetasComponent implements OnInit {
  private productoService = inject(ProductoService);
  private notificationService = inject(NotificationService);
  niimbot = inject(NiimbotService);

  @ViewChild('inputBusqueda') inputBusqueda?: ElementRef<HTMLInputElement>;

  readonly maxCopias = MAX_COPIAS;
  cargando = signal(true);
  errorCarga = signal(false);
  items = signal<ItemEtiqueta[]>([]);
  busqueda = signal('');
  soloSeleccionados = signal(false);
  limiteFilas = signal(FILAS_POR_TANDA);

  /** id de producto -> cantidad de etiquetas. Es independiente del buscador y los filtros. */
  seleccion = signal<ReadonlyMap<number, number>>(new Map());

  filtrados = computed(() => {
    const consulta = prepararConsulta(this.busqueda());
    const seleccion = this.seleccion();
    const solo = this.soloSeleccionados();
    const base = solo ? this.items().filter((item) => seleccion.has(item.id)) : this.items();
    return filtrarProductos(base, consulta, (item) => item.producto).items;
  });
  visibles = computed(() => this.filtrados().slice(0, this.limiteFilas()));
  todosMarcados = computed(
    () => this.filtrados().length > 0 && this.filtrados().every((i) => this.seleccion().has(i.id)),
  );
  totalEtiquetas = computed(() => [...this.seleccion().values()].reduce((a, b) => a + b, 0));

  ngOnInit() {
    this.cargarProductos();
  }

  cargarProductos() {
    this.cargando.set(true);
    this.errorCarga.set(false);
    this.productoService.getAll('', true, 1, 10000).subscribe({
      next: (res) => {
        this.items.set(
          res.data.map((p) => ({ id: p.id!, producto: p, precio: Number(p.precio_efectivo) || 0 })),
        );
        this.cargando.set(false);
        setTimeout(() => this.inputBusqueda?.nativeElement.focus());
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set(true);
      },
    });
  }

  buscar(texto: string) {
    this.busqueda.set(texto);
    this.limiteFilas.set(FILAS_POR_TANDA);
  }

  mostrarMas() {
    this.limiteFilas.update((n) => n + FILAS_POR_TANDA);
  }

  /** Enter (o el lector de códigos): selecciona si hay un único resultado o un código exacto. */
  seleccionarConEnter() {
    const texto = this.busqueda().trim();
    if (!texto || this.niimbot.ocupada()) return;

    const exacto = buscarPorCodigo(this.items().map((i) => i.producto), texto);
    const candidatos = exacto ? this.items().filter((i) => i.producto === exacto) : this.filtrados();
    if (candidatos.length === 1) {
      this.marcar(candidatos, true);
      this.buscar('');
    } else if (candidatos.length === 0) {
      this.notificationService.show('No se encontró ningún producto', 'warning');
    }
  }

  marcar(items: ItemEtiqueta[], marcado: boolean) {
    this.seleccion.update((actual) => {
      const nueva = new Map(actual);
      for (const { id } of items) {
        if (!marcado) nueva.delete(id);
        else if (!nueva.has(id)) nueva.set(id, 1);
      }
      return nueva;
    });
  }

  cambiarCopias(id: number, input: HTMLInputElement) {
    const copias = normalizarCopias(input.value);
    input.value = String(copias);
    this.seleccion.update((actual) => new Map(actual).set(id, copias));
  }

  limpiarSeleccion() {
    this.seleccion.set(new Map());
    this.soloSeleccionados.set(false);
  }

  async imprimir() {
    const elegidos = this.items().filter((i) => this.seleccion().has(i.id));
    const trabajos = elegidos.map((i) => ({
      datos: datosDeEtiqueta(i.producto, this.niimbot.mostrarPrecio() ? i.precio : null),
      copias: this.seleccion().get(i.id)!,
    }));
    const total = this.totalEtiquetas();

    // Lo que sale se va destildando: si se corta, queda seleccionado solo lo que falta
    let impresos = 0;
    const completo = await this.niimbot.imprimir(trabajos, (i) => {
      impresos++;
      this.marcar([elegidos[i]], false);
    });

    if (completo) {
      this.soloSeleccionados.set(false);
      this.notificationService.show(total === 1 ? '¡Etiqueta impresa!' : `¡${total} etiquetas impresas!`, 'success');
    } else {
      this.notificationService.show(
        `Salieron ${impresos} de ${elegidos.length} productos. Los que faltan siguen seleccionados.`,
        'warning',
      );
    }
  }
}
