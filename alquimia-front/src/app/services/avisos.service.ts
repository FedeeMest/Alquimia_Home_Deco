import { Injectable, signal } from '@angular/core';

export interface Aviso {
  texto: string;
  accion?: { texto: string; hacer: () => void };
}

@Injectable({ providedIn: 'root' })
export class AvisosService {
  readonly actual = signal<Aviso | null>(null);
  private reloj?: ReturnType<typeof setTimeout>;

  mostrar(texto: string, accion?: Aviso['accion']): void {
    this.actual.set({ texto, accion });
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => this.actual.set(null), 3500);
  }

  cerrar(): void {
    this.actual.set(null);
  }
}
