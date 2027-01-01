import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { Clasificacion, ClasificacionService, mensajeDeError, TipoLista } from '../../services/clasificacion.service';
import { ConfirmService } from '../../services/confirm.service';
import { NotificationService } from '../../services/notification.service';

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
      ? { nueva: 'Nueva categoría', una: 'la categoría', otra: 'otra categoría', agregada: 'Categoría agregada', ninguna: 'Todavía no hay categorías.' }
      : { nueva: 'Nuevo proveedor', una: 'el proveedor', otra: 'otro proveedor', agregada: 'Proveedor agregado', ninguna: 'Todavía no hay proveedores.' },
  );

  protected lista = signal<Clasificacion[]>([]);
  protected estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected ocupado = signal(false);
  protected nuevo = signal('');
  /** La fila que se está editando o eliminando */
  protected abierta = signal<{ id: number; modo: 'editar' | 'eliminar' } | null>(null);
  protected nombre = signal('');
  protected destino = signal<number | null>(null);

  protected plural = plural;

  constructor() {
    effect(() => {
      this.tipo();
      untracked(() => {
        this.lista.set([]);
        this.nuevo.set('');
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

  protected agregar(): void {
    const nombre = this.nuevo().trim();
    if (!nombre) return;
    void this.hacer(async () => {
      await firstValueFrom(this.servicio.crear(this.tipo(), nombre));
      this.nuevo.set('');
      return this.textos().agregada;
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
      return productos ? `Nombre guardado en ${plural(productos)}` : 'Nombre guardado';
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
      return `Eliminaste ${c.nombre}` + (destino ? `. Pasaste ${plural(productos)} a ${destino.nombre}` : '');
    });
  }

  private async hacer(accion: () => Promise<string>): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const aviso = await accion();
      await this.cargar();
      this.avisos.show(aviso, 'success');
    } catch (e) {
      this.avisos.show(mensajeDeError(e), 'error');
    } finally {
      this.ocupado.set(false);
    }
  }
}
