import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { Clasificacion, ClasificacionService, mensajeDeError, TipoLista } from '../../services/clasificacion.service';
import { ConfirmService } from '../../services/confirm.service';
import { NotificationService } from '../../services/notification.service';
import { normalizarTexto } from '../../utils/busqueda';

const POR_PAGINA = 10;

const plural = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`;

@Component({
  selector: 'app-clasificaciones',
  imports: [FormsModule, RouterLink],
  templateUrl: './clasificaciones.html',
})
export class ClasificacionesComponent {
  private servicio = inject(ClasificacionService);
  private avisos = inject(NotificationService);
  private confirmar = inject(ConfirmService);

  readonly pestanas = [
    { tipo: 'categorias' as TipoLista, nombre: 'Categorías' },
    { tipo: 'proveedores' as TipoLista, nombre: 'Proveedores' },
  ];
  protected tipo = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p): TipoLista => (p.get('ver') === 'proveedores' ? 'proveedores' : 'categorias'))),
    { initialValue: 'categorias' as TipoLista },
  );
  protected textos = computed(() =>
    this.tipo() === 'categorias'
      ? { nueva: 'Nueva categoría', una: 'la categoría', otra: 'otra categoría', buscar: 'Buscar categoría', agregada: 'Categoría agregada', ninguna: 'Todavía no hay categorías.' }
      : { nueva: 'Nuevo proveedor', una: 'el proveedor', otra: 'otro proveedor', buscar: 'Buscar proveedor', agregada: 'Proveedor agregado', ninguna: 'Todavía no hay proveedores.' },
  );

  protected lista = signal<Clasificacion[]>([]);
  protected estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected ocupado = signal(false);
  protected nuevo = signal('');
  /** La fila que se está editando o eliminando */
  protected abierta = signal<{ id: number; modo: 'editar' | 'eliminar' } | null>(null);
  protected nombre = signal('');
  protected destino = signal<number | null>(null);

  protected busqueda = signal('');
  private pedida = signal(1);
  /** Cada palabra tiene que estar en el nombre, en cualquier orden y sin importar acentos */
  protected encontradas = computed(() => {
    const palabras = normalizarTexto(this.busqueda()).split(' ');
    return this.lista().filter((c) => palabras.every((p) => normalizarTexto(c.nombre).includes(p)));
  });
  protected paginas = computed(() => Math.max(1, Math.ceil(this.encontradas().length / POR_PAGINA)));
  /** Si se eliminó lo último de la página final, queda en la anterior */
  protected pagina = computed(() => Math.min(this.pedida(), this.paginas()));
  protected desde = computed(() => (this.pagina() - 1) * POR_PAGINA);
  protected visibles = computed(() => this.encontradas().slice(this.desde(), this.desde() + POR_PAGINA));
  protected conBuscador = computed(() => this.lista().length > POR_PAGINA);

  protected plural = plural;

  constructor() {
    effect(() => {
      this.tipo();
      untracked(() => {
        this.lista.set([]);
        this.nuevo.set('');
        this.buscar('');
        void this.cargar(true);
      });
    });
  }

  protected async cargar(desdeCero = false): Promise<void> {
    const tipo = this.tipo();
    if (desdeCero) this.estado.set('cargando');
    this.abierta.set(null);
    try {
      const lista = await firstValueFrom(this.servicio.obtener(tipo));
      if (tipo !== this.tipo()) return; // Cambiaron de pestaña mientras cargaba
      this.lista.set(lista);
      this.estado.set('listo');
    } catch {
      if (tipo === this.tipo() && desdeCero) this.estado.set('error');
    }
  }

  protected buscar(texto: string): void {
    this.busqueda.set(texto);
    this.irA(1);
  }

  protected irA(pagina: number): void {
    this.abierta.set(null);
    this.pedida.set(pagina);
  }

  /** Después de agregar o renombrar, muestra la página donde quedó */
  private mostrar(id: number): void {
    if (!this.encontradas().some((c) => c.id === id)) this.busqueda.set('');
    const i = this.encontradas().findIndex((c) => c.id === id);
    if (i >= 0) this.pedida.set(Math.floor(i / POR_PAGINA) + 1);
  }

  protected agregar(): void {
    const nombre = this.nuevo().trim();
    if (!nombre) return;
    void this.hacer(async () => {
      const { id } = await firstValueFrom(this.servicio.crear(this.tipo(), nombre));
      this.nuevo.set('');
      return { aviso: this.textos().agregada, id };
    });
  }

  protected editar(c: Clasificacion): void {
    this.nombre.set(c.nombre);
    this.abierta.set({ id: c.id, modo: 'editar' });
  }

  protected guardar(c: Clasificacion): void {
    const nombre = this.nombre().trim();
    if (!nombre || nombre === c.nombre) return this.abierta.set(null);
    void this.hacer(async () => {
      const { productos } = await firstValueFrom(this.servicio.renombrar(this.tipo(), c.id, nombre));
      return { aviso: productos ? `Nombre guardado en ${plural(productos)}` : 'Nombre guardado', id: c.id };
    });
  }

  protected async eliminar(c: Clasificacion): Promise<void> {
    if (c.productos) {
      this.destino.set(null);
      this.abierta.set({ id: c.id, modo: 'eliminar' });
      return;
    }
    const si = await this.confirmar.ask({
      title: `Eliminar "${c.nombre}"`,
      message: `No ${this.tipo() === 'categorias' ? 'la' : 'lo'} usa ningún producto. Deja de aparecer en el formulario.`,
      confirmText: 'Eliminar',
      type: 'danger',
    });
    if (si) void this.borrar(c);
  }

  protected pasarYEliminar(c: Clasificacion): void {
    const destino = this.lista().find((x) => x.id === this.destino());
    if (destino) void this.borrar(c, destino);
  }

  private borrar(c: Clasificacion, destino?: Clasificacion): Promise<void> {
    return this.hacer(async () => {
      const { productos } = await firstValueFrom(this.servicio.eliminar(this.tipo(), c.id, destino?.id));
      return { aviso: `Eliminaste ${c.nombre}` + (destino ? `. Pasaste ${plural(productos)} a ${destino.nombre}` : '') };
    });
  }

  private async hacer(accion: () => Promise<{ aviso: string; id?: number }>): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const { aviso, id } = await accion();
      await this.cargar();
      if (id) this.mostrar(id);
      this.avisos.show(aviso, 'success');
    } catch (e) {
      this.avisos.show(mensajeDeError(e), 'error');
    } finally {
      this.ocupado.set(false);
    }
  }
}
