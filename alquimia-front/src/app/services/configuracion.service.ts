import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment.prod';

@Injectable({ providedIn: 'root' })
export class ConfiguracionService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/configuracion`;

  obtener(): Observable<any> { return this.http.get(this.apiUrl); }
  guardar(data: any): Observable<any> { return this.http.put(this.apiUrl, data); }
  aplicarMasivo(simular = false): Observable<any> { return this.http.post(`${this.apiUrl}/aplicar-todos${simular ? '?simular=1' : ''}`, {}); }
}