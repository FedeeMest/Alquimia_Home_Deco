import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ConfiguracionService } from '../../services/configuracion.service';
import { NotificationService } from '../../services/notification.service';
import { completar, Consultado, mensajeBusqueda, mensajeProductos, Mensajes, ORIGINALES, Texto } from '../../utils/mensajes';
import { TextoWhatsapp } from '../tienda/texto-whatsapp';

const EJEMPLOS: Consultado[] = [
  { nombre: 'MANTEL TRIGO BEIGE - 2,50 X 1,40', agotado: false, precio: '$ 78.000 con tarjeta, $ 65.000 en efectivo', link: `${location.origin}/producto/62` },
  { nombre: 'DIFUSOR LINEN BALI', agotado: false, precio: '$ 34.000 con tarjeta, $ 29.000 en efectivo', link: `${location.origin}/producto/253` },
];

/** El local cambia los textos con los que llegan las consultas desde la tienda */
@Component({
  selector: 'app-mensajes-whatsapp',
  imports: [FormsModule, TextoWhatsapp],
  templateUrl: './mensajes-whatsapp.html',
})
export class MensajesWhatsapp {
  private config = inject(ConfiguracionService);
  private notification = inject(NotificationService);
  private campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected casos: { id: Texto; nombre: string; cuando: string; dato: string; boton: string }[] = [
    { id: 'uno', nombre: 'Un producto', cuando: 'Cuando consultan por un solo producto.', dato: '{producto}', boton: 'Insertar el producto' },
    { id: 'varios', nombre: 'Varios productos', cuando: 'Cuando suman más de uno a la misma consulta.', dato: '{productos}', boton: 'Insertar la lista' },
    { id: 'agotado', nombre: 'Sin stock', cuando: 'Cuando consultan por un producto sin stock.', dato: '{producto}', boton: 'Insertar el producto' },
    { id: 'general', nombre: 'Consulta general', cuando: 'Cuando escriben sin elegir ningún producto.', dato: '', boton: '' },
    { id: 'busqueda', nombre: 'No lo encontró', cuando: 'Cuando buscan algo y no aparece en el catálogo.', dato: '{busqueda}', boton: 'Insertar lo que buscó' },
  ];
  protected caso = signal(this.casos[0]);
  protected estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected guardando = signal(false);
  private guardados = signal<Mensajes>(ORIGINALES);
  protected datos = signal<Mensajes>(ORIGINALES);
  protected cambiado = computed(() => JSON.stringify(this.datos()) !== JSON.stringify(this.guardados()));
  protected esOriginal = computed(() => this.datos()[this.caso().id].trim() === ORIGINALES[this.caso().id]);

  protected previa = computed(() => {
    const m = completar(this.datos());
    switch (this.caso().id) {
      case 'uno':
        return mensajeProductos(m, EJEMPLOS.slice(0, 1));
      case 'varios':
        return mensajeProductos(m, EJEMPLOS);
      case 'agotado':
        return mensajeProductos(m, [{ ...EJEMPLOS[0], agotado: true }]);
      case 'general':
        return m.general;
      case 'busqueda':
        return mensajeBusqueda(m, 'mantel navideño');
    }
  });

  constructor() {
    this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.poner(await firstValueFrom(this.config.obtenerMensajes()));
      this.estado.set('listo');
    } catch {
      this.estado.set('error');
    }
  }

  protected cambiar(parcial: Partial<Mensajes>): void {
    this.datos.update((d) => ({ ...d, ...parcial }));
  }

  protected escribir(texto: string): void {
    this.cambiar({ [this.caso().id]: texto });
  }

  protected volverAlOriginal(): void {
    this.escribir(ORIGINALES[this.caso().id]);
  }

  /** Pone el dato donde está el cursor */
  protected insertar(): void {
    const campo = this.campo()!.nativeElement;
    const { dato } = this.caso();
    const inicio = campo.selectionStart;
    this.escribir(campo.value.slice(0, inicio) + dato + campo.value.slice(campo.selectionEnd));
    setTimeout(() => {
      campo.focus();
      campo.setSelectionRange(inicio + dato.length, inicio + dato.length);
    });
  }

  protected async guardar(): Promise<void> {
    this.guardando.set(true);
    try {
      this.poner(await firstValueFrom(this.config.guardarMensajes(completar(this.datos()))));
      this.notification.show('Mensajes guardados. Ya se usan en la tienda.', 'success');
    } catch {
      this.notification.show('No se pudieron guardar los mensajes', 'error');
    } finally {
      this.guardando.set(false);
    }
  }

  private poner(m: Partial<Mensajes>): void {
    this.guardados.set(completar(m));
    this.datos.set(this.guardados());
  }
}
