import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface SystemConfig {
  delaiAnnulation: number;
  heureOuverture: string;
  heureFermeture: string;
  joursActifs: { [key: string]: boolean };
  dureeCreneau: number;
  modeMaintenance: boolean;
  messageMaintenance: string;
  delaiAvantPriseRdv: number;
  maxRdvActifsPatient: number;
  sanctionsAbsence: number;
  dureeBlocageAbsence?: number;
}

const DEFAULT_CONFIG: SystemConfig = {
  delaiAnnulation: 24,
  heureOuverture: '08:00',
  heureFermeture: '17:00',
  joursActifs: {
    lundi: true, mardi: true, mercredi: true,
    jeudi: true, vendredi: true, samedi: false, dimanche: false
  },
  dureeCreneau: 30,
  modeMaintenance: false,
  messageMaintenance: 'La plateforme est temporairement en maintenance. Veuillez réessayer plus tard.',
  delaiAvantPriseRdv: 2,
  maxRdvActifsPatient: 2,
  sanctionsAbsence: 3,
  dureeBlocageAbsence: 6
};

const STORAGE_KEY = 'smarthealthcare_system_config';
const API_BASE = 'http://localhost:8080/api/system-config';

@Injectable({ providedIn: 'root' })
export class SystemConfigService {
  constructor(private http: HttpClient) {}

  getConfig(): Observable<SystemConfig> {
    return this.http.get<SystemConfig>(`${API_BASE}`).pipe(
      catchError(() => {
        // Fallback: load from localStorage
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          try { return of(JSON.parse(stored) as SystemConfig); } catch {}
        }
        return of({ ...DEFAULT_CONFIG });
      })
    );
  }

  saveConfig(config: SystemConfig): Observable<SystemConfig> {
    // Always save to localStorage as local backup
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));

    return this.http.put<SystemConfig>(`${API_BASE}`, config).pipe(
      catchError(() => {
        // If backend unavailable, persist locally and return success
        return of(config);
      })
    );
  }

  /** Expose config synchronously for other services (from localStorage) */
  getConfigSync(): SystemConfig {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try { return { ...DEFAULT_CONFIG, ...JSON.parse(stored) }; } catch {}
    }
    return { ...DEFAULT_CONFIG };
  }

  getDureeCreneau(): number {
    return this.getConfigSync().dureeCreneau;
  }

  getMaxRdvActifsPatient(): number {
    return this.getConfigSync().maxRdvActifsPatient;
  }
}
