import { Injectable, computed, signal } from '@angular/core';
import type { NiimbotAbstractClient } from '@mmote/niimbluelib';
import { DatosEtiqueta, dibujarEtiqueta } from '../utils/etiqueta';

export type ConexionNiimbot = 'usb' | 'bluetooth';
export type EstadoNiimbot = 'desconectada' | 'conectando' | 'conectada' | 'imprimiendo';

export interface TrabajoEtiqueta {
  datos: DatosEtiqueta;
  copias: number;
}

const IMPRESORA_OCUPADA = 9;
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CLAVE_MOSTRAR_PRECIO = 'alquimia_etiqueta_mostrar_precio';

function leerMostrarPrecio(): boolean {
  try {
    return localStorage.getItem(CLAVE_MOSTRAR_PRECIO) === 'si';
  } catch {
    return false;
  }
}

const DENSIDAD = 3; // La B1 acepta de 1 (claro) a 5 (oscuro)

const ERRORES_IMPRESORA: Record<number, string> = {
  1: 'La tapa de la impresora está abierta.',
  2: 'La impresora no tiene etiquetas.',
  3: 'La impresora tiene poca batería.',
  4: 'Hay un problema con la batería de la impresora.',
  5: 'La impresión se canceló desde la impresora.',
  7: 'La impresora está muy caliente. Esperá unos minutos.',
  8: 'La etiqueta no salió bien. Revisá que el rollo no esté trabado.',
  9: 'La impresora está ocupada. Probá de nuevo en unos segundos.',
  16: 'La impresora no reconoce el rollo de etiquetas.',
};

/**
 * Imprime en la Niimbot directo desde el navegador (USB o Bluetooth), sin programas
 * intermedios. Requiere Chrome o Edge, y que la app esté en https o en localhost.
 * Es un servicio global: la conexión se mantiene al pasar de un producto a otro.
 */
@Injectable({ providedIn: 'root' })
export class NiimbotService {
  readonly estado = signal<EstadoNiimbot>('desconectada');
  readonly lista = computed(() => this.estado() === 'conectada');
  readonly ocupada = computed(() => this.estado() === 'conectando' || this.estado() === 'imprimiendo');

  /** Último error de conexión o impresión, listo para mostrar. */
  readonly error = signal('');
  /** Avance de la tanda que se está imprimiendo, en productos. */
  readonly progreso = signal({ hechos: 0, total: 0 });
  readonly deteniendo = signal(false);

  /** Si las etiquetas llevan precio. Vale para las dos pantallas y se recuerda en este equipo. */
  readonly mostrarPrecio = signal(leerMostrarPrecio());

  readonly soportaUsb = 'serial' in navigator;
  readonly soportaBluetooth = 'bluetooth' in navigator;

  private cliente?: NiimbotAbstractClient;

  cambiarMostrarPrecio(mostrar: boolean) {
    this.mostrarPrecio.set(mostrar);
    try {
      localStorage.setItem(CLAVE_MOSTRAR_PRECIO, mostrar ? 'si' : 'no');
    } catch {
      // Sin almacenamiento disponible: vale hasta recargar la página
    }
  }

  /** Descarga la librería por adelantado, así el navegador no bloquea el selector de dispositivos. */
  precargar() {
    this.libreria().catch(() => {});
  }

  /** Tiene que llamarse desde un click: abre el selector de dispositivos del navegador. */
  async conectar(tipo: ConexionNiimbot): Promise<void> {
    if (this.ocupada()) return;
    this.estado.set('conectando');
    this.error.set('');

    let cliente: NiimbotAbstractClient | undefined;
    try {
      const lib = await this.libreria();
      await this.cliente?.disconnect();

      const nuevo: NiimbotAbstractClient =
        tipo === 'usb' ? new lib.NiimbotSerialClient() : new lib.NiimbotBluetoothClient();
      cliente = nuevo;
      this.cliente = nuevo;
      nuevo.on('disconnect', () => {
        if (this.cliente === nuevo) this.estado.set('desconectada');
      });

      nuevo.setFetchRfidOnPrintEnd(false); // Esa consulta se cruzaría con la etiqueta siguiente
      await nuevo.connect();
      this.estado.set('conectada');
    } catch (e) {
      await cliente?.disconnect().catch(() => {});
      this.cliente = undefined;
      this.estado.set('desconectada');
      this.error.set(this.explicarErrorConexion(e, tipo));
    }
  }

  /**
   * Imprime una etiqueta o una tanda. Cada producto va como un trabajo aparte: si algo
   * falla a mitad de camino se sabe exactamente cuáles salieron (ver alImprimir).
   * Devuelve true si se imprimió todo.
   */
  async imprimir(trabajos: TrabajoEtiqueta[], alImprimir?: (indice: number) => void): Promise<boolean> {
    const cliente = this.cliente;
    if (!cliente || !this.lista() || trabajos.length === 0) return false;

    this.estado.set('imprimiendo');
    this.error.set('');
    this.deteniendo.set(false);
    this.progreso.set({ hechos: 0, total: trabajos.length });

    try {
      cliente.stopHeartbeat(); // Que no se mezcle con los datos de las etiquetas
      for (let i = 0; i < trabajos.length; i++) {
        if (this.deteniendo()) return false;
        await this.imprimirTrabajo(cliente, trabajos[i]);
        this.progreso.set({ hechos: i + 1, total: trabajos.length });
        alImprimir?.(i);
      }
      return true;
    } catch (e) {
      console.error('Niimbot:', e);
      this.error.set(this.explicarErrorImpresion(e));
      return false;
    } finally {
      this.deteniendo.set(false);
      if (cliente.isConnected()) {
        cliente.startHeartbeat();
        this.estado.set('conectada');
      } else {
        this.estado.set('desconectada');
      }
    }
  }

  /** Corta la tanda al terminar el producto que se está imprimiendo. */
  detener() {
    if (this.estado() === 'imprimiendo') this.deteniendo.set(true);
  }

  private async imprimirTrabajo(cliente: NiimbotAbstractClient, { datos, copias }: TrabajoEtiqueta) {
    const lib = await this.libreria();
    const canvas = document.createElement('canvas');
    dibujarEtiqueta(canvas, datos);
    const imagen = lib.ImageEncoder.encodeCanvas(canvas, lib.PageColorType.SingleColor, 'top');
    const tarea = cliente.protocol.newPrintTask(cliente.getPrintTaskType() ?? 'B1', {
      totalPages: copias,
      density: DENSIDAD,
      labelType: lib.LabelType.WithGaps,
    });

    let limite: ReturnType<typeof setTimeout> | undefined;
    try {
      // Puede seguir acomodando el papel de la etiqueta anterior: se insiste unos segundos
      for (let intento = 1; ; intento++) {
        try {
          await tarea.printInit();
          break;
        } catch (e) {
          if ((e as { reasonId?: number }).reasonId !== IMPRESORA_OCUPADA || intento >= 10) throw e;
          await esperar(500);
        }
      }
      await tarea.printPage(imagen, copias);
      await tarea.waitForPageFinished();
      await Promise.race([
        tarea.waitForFinished(),
        new Promise<never>((_, reject) => {
          limite = setTimeout(() => reject(new Error('Tiempo agotado')), 20_000 + copias * 5_000);
        }),
      ]);
    } finally {
      clearTimeout(limite);
      // Si la impresora se desconectó, esto falla: no tiene que tapar el error original
      try {
        for (let i = 0; i < 10 && !(await tarea.printEnd()); i++) await esperar(300);
      } catch (e) {
        console.warn('Niimbot printEnd', e);
      }
    }
  }

  private async libreria(): Promise<typeof import('@mmote/niimbluelib')> {
    const modulo = await import('@mmote/niimbluelib');
    // Es CommonJS: en el build de producción todo queda adentro de "default"
    return (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
  }

  private explicarErrorConexion(e: unknown, tipo: ConexionNiimbot): string {
    console.error('Niimbot:', e);
    const nombre = e instanceof DOMException ? e.name : '';
    if (nombre === 'NotFoundError') return 'No se eligió ninguna impresora.';
    if (tipo === 'usb') {
      return nombre === 'NetworkError' || nombre === 'InvalidStateError'
        ? 'El puerto USB está ocupado. Cerrá el programa de Niimbot y otras pestañas de la app, y probá de nuevo.'
        : 'La impresora no respondió. Fijate que esté encendida y probá con otro puerto de la lista.';
    }
    return 'No se pudo conectar por Bluetooth. Fijate que esté encendida y que no esté conectada a la app de Niimbot en un celular.';
  }

  private explicarErrorImpresion(e: unknown): string {
    const codigo = (e as { reasonId?: number })?.reasonId;
    if (codigo) return ERRORES_IMPRESORA[codigo] ?? `La impresora devolvió el error ${codigo}.`;
    return 'Se cortó la comunicación con la impresora. Revisá que esté encendida y volvé a intentar.';
  }
}
