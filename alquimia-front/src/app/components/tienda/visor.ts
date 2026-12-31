import { afterNextRender, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { ActivaALaVista } from './activa-a-la-vista.directive';
import { FotoDirective } from './foto.directive';
import { Modal } from './modal';

const MAX = 6;
const DOBLE_TOQUE_MS = 320;

/** Fotos a pantalla completa. Pellizco, doble toque, rueda, arrastre, deslizar y flechas del teclado. */
@Component({
  selector: 'app-visor',
  imports: [Modal, ActivaALaVista, FotoDirective],
  host: { '(document:keydown)': 'tecla($event)' },
  template: `
    <app-modal clase="visor" [titulo]="titulo()" (cerrar)="cerrar.emit()">
      <div
        #lienzo
        class="visor-lienzo"
        [class.ampliado]="escala() > 1"
        (pointerdown)="bajar($event)"
        (pointermove)="mover($event)"
        (pointerup)="soltar($event)"
        (pointercancel)="dedos.delete($event.pointerId)"
        (wheel)="rueda($event)"
      >
        <div class="visor-imagen" [style.transform]="transformacion()">
          @if (fotos()[indice()]; as f) {
            <img [appFoto]="f" [ancho]="1600" [alt]="titulo()" draggable="false" />
          }
        </div>
        <div class="visor-ayuda" [style.opacity]="ayuda() ? 1 : 0">
          {{ conMouse ? 'Hacé clic o usá la rueda para acercar' : 'Pellizcá o tocá dos veces para acercar' }}
        </div>
      </div>
      @if (fotos().length > 1) {
        <button
          type="button"
          class="visor-flecha left-3 top-1/2"
          aria-label="Foto anterior"
          [disabled]="indice() === 0"
          (click)="ir(indice() - 1)"
        >
          ‹
        </button>
        <button
          type="button"
          class="visor-flecha right-3 top-1/2"
          aria-label="Foto siguiente"
          [disabled]="indice() === fotos().length - 1"
          (click)="ir(indice() + 1)"
        >
          ›
        </button>
      }
      <div class="visor-pie">
        <button type="button" class="btn-icono text-3xl" aria-label="Alejar" (click)="acercarAlCentro(0.625)">−</button>
        <b class="min-w-14 text-center">{{ porcentaje() }}%</b>
        <button type="button" class="btn-icono text-2xl" aria-label="Acercar" (click)="acercarAlCentro(1.6)">+</button>
        @if (fotos().length > 1) {
          <div class="miniaturas" [appActivaALaVista]="indice()">
            @for (f of fotos(); track f) {
              <button
                type="button"
                [attr.aria-label]="'Foto ' + ($index + 1)"
                [attr.aria-pressed]="$index === indice()"
                (click)="ir($index)"
              >
                <img [appFoto]="f" [ancho]="160" alt="" />
              </button>
            }
          </div>
        }
      </div>
    </app-modal>
  `,
})
export class Visor {
  readonly fotos = input.required<string[]>();
  readonly titulo = input.required<string>();
  readonly inicial = input(0);
  readonly cerrar = output<void>();

  protected readonly conMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  protected readonly indice = signal(0);
  protected readonly escala = signal(1);
  protected readonly ayuda = signal(true);
  private posicion = signal({ x: 0, y: 0 });
  protected readonly porcentaje = computed(() => Math.round(this.escala() * 100));
  protected readonly transformacion = computed(() => `translate(${this.posicion().x}px, ${this.posicion().y}px) scale(${this.escala()})`);

  private lienzo = viewChild.required<ElementRef<HTMLElement>>('lienzo');
  protected readonly dedos = new Map<number, [number, number]>();
  private inicio: [number, number] = [0, 0];
  private recorrido = 0;
  private pellizco = 0;
  private huboPellizco = false;
  private ultimoToque = { t: 0, x: 0, y: 0 };

  constructor() {
    afterNextRender(() => {
      this.ir(this.inicial());
      setTimeout(() => this.ayuda.set(false), 2600);
    });
  }

  protected ir(i: number): void {
    this.indice.set(Math.max(0, Math.min(this.fotos().length - 1, i)));
    this.escala.set(1);
    this.posicion.set({ x: 0, y: 0 });
  }

  protected acercarAlCentro(factor: number): void {
    const { clientWidth, clientHeight } = this.lienzo().nativeElement;
    this.acercar(factor, clientWidth / 2, clientHeight / 2);
  }

  /** Acerca dejando quieto el punto (cx, cy) */
  private acercar(factor: number, cx: number, cy: number): void {
    const antes = this.escala();
    const ahora = Math.max(1, Math.min(MAX, antes * factor));
    const { x, y } = this.posicion();
    this.escala.set(ahora);
    this.ubicar(cx - ((cx - x) * ahora) / antes, cy - ((cy - y) * ahora) / antes);
  }

  /** Evita que la foto se vaya de la pantalla */
  private ubicar(x: number, y: number): void {
    const { clientWidth: w, clientHeight: h } = this.lienzo().nativeElement;
    const s = this.escala();
    this.posicion.set({ x: Math.min(0, Math.max(w - w * s, x)), y: Math.min(0, Math.max(h - h * s, y)) });
  }

  private punto(e: MouseEvent): [number, number] {
    const r = this.lienzo().nativeElement.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  protected bajar(e: PointerEvent): void {
    this.lienzo().nativeElement.setPointerCapture(e.pointerId);
    const p = this.punto(e);
    this.dedos.set(e.pointerId, p);
    if (this.dedos.size === 1) {
      this.inicio = p;
      this.recorrido = 0;
      this.huboPellizco = false;
    } else if (this.dedos.size === 2) {
      const [a, b] = [...this.dedos.values()];
      this.pellizco = Math.hypot(a[0] - b[0], a[1] - b[1]);
      this.huboPellizco = true;
    }
  }

  protected mover(e: PointerEvent): void {
    const antes = this.dedos.get(e.pointerId);
    if (!antes) return;
    const p = this.punto(e);
    this.dedos.set(e.pointerId, p);
    if (this.dedos.size === 2) {
      const [a, b] = [...this.dedos.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      this.acercar(d / (this.pellizco || d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      this.pellizco = d;
      return;
    }
    this.recorrido = Math.max(this.recorrido, Math.hypot(p[0] - this.inicio[0], p[1] - this.inicio[1]));
    if (this.escala() > 1) this.ubicar(this.posicion().x + p[0] - antes[0], this.posicion().y + p[1] - antes[1]);
  }

  protected soltar(e: PointerEvent): void {
    this.dedos.delete(e.pointerId);
    if (this.huboPellizco) return;
    const [x, y] = this.punto(e);
    const dx = x - this.inicio[0];
    if (this.escala() === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(y - this.inicio[1])) {
      this.ir(this.indice() + (dx < 0 ? 1 : -1));
    } else if (this.recorrido < 8) {
      const t = this.ultimoToque;
      const doble = e.timeStamp - t.t < DOBLE_TOQUE_MS && Math.hypot(x - t.x, y - t.y) < 40;
      if (e.pointerType !== 'mouse' && !doble) {
        this.ultimoToque = { t: e.timeStamp, x, y };
        return;
      }
      this.ultimoToque = { t: 0, x: 0, y: 0 };
      if (this.escala() > 1) this.ir(this.indice());
      else this.acercar(2.6, x, y);
    }
  }

  protected rueda(e: WheelEvent): void {
    e.preventDefault();
    this.acercar(e.deltaY < 0 ? 1.18 : 1 / 1.18, ...this.punto(e));
  }

  protected tecla(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft') this.ir(this.indice() - 1);
    else if (e.key === 'ArrowRight') this.ir(this.indice() + 1);
    else if (e.key === '+' || e.key === '=') this.acercarAlCentro(1.6);
    else if (e.key === '-') this.acercarAlCentro(0.625);
  }
}
