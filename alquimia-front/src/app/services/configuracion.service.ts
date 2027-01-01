import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Mensajes } from '../utils/mensajes';
import { environment } from '../../environments/environment.prod';

@Injectable({ providedIn: 'root' })
export class ConfiguracionService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/configuracion`;

  obtener(): Observable<any> { return this.http.get(this.apiUrl); }
  guardar(data: any): Observable<any> { return this.http.put(this.apiUrl, data); }
  obtenerMensajes(): Observable<Partial<Mensajes>> { return this.http.get<Partial<Mensajes>>(`${this.apiUrl}/mensajes`); }
  guardarMensajes(m: Mensajes): Observable<Mensajes> { return this.http.put<Mensajes>(`${this.apiUrl}/mensajes`, m); }
  aplicarMasivo(simular = false): Observable<any> { return this.http.post(`${this.apiUrl}/aplicar-todos${simular ? '?simular=1' : ''}`, {}); }
}