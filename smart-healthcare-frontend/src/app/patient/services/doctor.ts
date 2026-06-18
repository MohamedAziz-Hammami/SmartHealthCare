import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class Doctor {
  private apiUrl = `${environment.apiUrl}/api/medecins`;

  constructor(private http: HttpClient) {}

  getAllMedecins(): Observable<any[]> {
    return this.http.get<any[]>(this.apiUrl);
  }
}