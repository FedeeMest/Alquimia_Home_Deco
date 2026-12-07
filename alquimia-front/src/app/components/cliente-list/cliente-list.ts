import { Component, DestroyRef, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { ClienteService } from '../../services/cliente.service';
import { NotificationService } from '../../services/notification.service';
import { ConfirmService } from '../../services/confirm.service'; 

@Component({
  selector: 'app-cliente-list',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './cliente-list.html'
})
export class ClienteListComponent implements OnInit {
  private clienteService = inject(ClienteService);
  private notificationService = inject(NotificationService);
  private confirmService = inject(ConfirmService); 
  private cd = inject(ChangeDetectorRef);

  private destroyRef = inject(DestroyRef);
  private escritura = new Subject<void>();
  private consultaActual?: Subscription;

  clientes: any[] = [];
  loading = true;
  
  terminoBusqueda: string = '';
  page: number = 1;
  limit: number = 10;
  total: number = 0;
  totalPages: number = 1;

  mostrarFiltros: boolean = false;
  filtros = {
    tipo: '',
    orden: 'nombre_asc'
  };

  get conteoFiltrosActivos(): number {
    let count = 0;
    if (this.filtros.tipo !== '') count++;
    if (this.filtros.orden !== 'nombre_asc') count++;
    return count;
  }

  ngOnInit() {
    this.escritura
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.buscar());
    this.cargarClientes();
  }

  cargarClientes() {
    this.loading = true;
    // CORREGIDO: Llamamos a getClientes()
    // Se descarta la consulta anterior: si llegara tarde, pisaría el resultado nuevo
    this.consultaActual?.unsubscribe();
    this.consultaActual = this.clienteService.getClientes(this.page, this.limit, this.terminoBusqueda.trim(), this.filtros.tipo, this.filtros.orden).subscribe({
      next: (resp: any) => {
        this.clientes = resp.data;
        this.total = resp.meta?.total || 0;
        this.totalPages = resp.meta?.totalPages || 1;
        this.loading = false;
        this.cd.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.notificationService.show('Error al cargar clientes', 'error');
        this.loading = false;
        this.cd.detectChanges();
      }
    });
  }

  alEscribir() {
    this.escritura.next();
  }

  buscar() {
    this.page = 1;
    this.cargarClientes();
  }

  limpiarBusqueda() {
    this.terminoBusqueda = '';
    this.buscar();
  }

  cambiarPagina(delta: number) {
    const nuevaPagina = this.page + delta;
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPages) {
      this.page = nuevaPagina;
      this.cargarClientes();
      this.cd.detectChanges();
    }
  }

  async eliminarCliente(id: number, nombre: string) {
    const confirmado = await this.confirmService.ask({
      title: '¿Eliminar Cliente?',
      message: `¿Estás seguro de que deseas eliminar permanentemente a ${nombre}?`,
      confirmText: 'Sí, Eliminar',
      type: 'danger'
    });

    if (!confirmado) return;

    // CORREGIDO: Llamamos a eliminarCliente()
    this.clienteService.eliminarCliente(id).subscribe({
      next: () => {
        this.notificationService.show('Cliente eliminado con éxito', 'success');
        this.cargarClientes();
        this.cd.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.notificationService.show('Error al eliminar cliente', 'error');
        this.cd.detectChanges();
      }
    });
  }
}