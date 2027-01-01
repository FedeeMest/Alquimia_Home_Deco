import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment.prod';

export type TipoLista = 'categorias' | 'proveedores';

export interface Clasificacion {
  id: number;
  nombre: string;
  /** Cuántos productos activos la usan */
  productos: number;
}

/** Las listas de categorías y proveedores que se ofrecen al cargar un producto */
@Injectable({ providedIn: 'root' })
export class ClasificacionService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/clasificaciones`;

  obtener(tipo: TipoLista): Observable<Clasificacion[]> {
    return this.http.get<Clasificacion[]>(`${this.apiUrl}/${tipo}`);
  }

  crear(tipo: TipoLista, nombre: string): Observable<Clasificacion> {
    return this.http.post<Clasificacion>(`${this.apiUrl}/${tipo}`, { nombre });
  }

  renombrar(tipo: TipoLista, id: number, nombre: string): Observable<{ productos: number }> {
    return this.http.put<{ productos: number }>(`${this.apiUrl}/${tipo}/${id}`, { nombre });
  }

  eliminar(tipo: TipoLista, id: number, pasarA?: number): Observable<{ productos: number }> {
    return this.http.delete<{ productos: number }>(`${this.apiUrl}/${tipo}/${id}`, { params: pasarA ? { pasarA } : {} });
  }
}

/** El mensaje que mandó el servidor, o uno general si no hubo respuesta */
export const mensajeDeError = (e: unknown): string =>
  e instanceof HttpErrorResponse && typeof e.error?.message === 'string' ? e.error.message : 'No hay conexión con el servidor. Probá de nuevo';
