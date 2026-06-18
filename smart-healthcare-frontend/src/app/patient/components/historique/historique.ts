import { Component, OnInit, ChangeDetectorRef, ViewEncapsulation, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-historique',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule, FormsModule],
  templateUrl: './historique.html',
  styleUrl: './historique.css'
})
export class HistoriqueComponent implements OnInit {
  @Input() pulseTimer: boolean = false;
  @Output() navigateToRdvFromHistorique = new EventEmitter<any>();

  patientId: string = '';
  patientNom: string = '';
  groupeSanguin: string = '';

  rdvs: any[] = [];
  loading: boolean = true;

  // Tabs & filtered lists
  activeTab: string = 'past';
  pastConfirmedRdvs: any[] = [];
  cancelledRdvs: any[] = [];

  // Dossier medical
  dossier: any = null;
  editingDossier: boolean = false;
  savingDossier: boolean = false;
  dossierForm = {
    allergies: '',
    antecedents: '',
    traitementActuel: ''
  };

  // Last prescription suggestion
  lastPrescriptionSuggestion: string = '';

  // Computed
  stats = { total: 0, confirmes: 0, annules: 0, enAttente: 0, medecinsDifferents: 0 };
  medecinsList: any[] = [];
  medecinTraitant: any = null;
  specialitesSummary: any[] = [];

  // Smart RDV banner
  prochainRdv: any = null;
  dernierRdv: any = null;
  isFuture: boolean = false;
  countdownDisplay: string = '';
  countdownDaysDisplay: string = '00';
  countdownHoursDisplay: string = '00';
  countdownMinutesDisplay: string = '00';
  countdownSecondsDisplay: string = '00';
  agoDisplay: string = '';
  private timerInterval: any;

  // RDV Detail Modal
  selectedRdv: any = null;

  // Rating Modal
  showRateModal: boolean = false;
  selectedRdvForRating: any = null;
  ratingStars: number = 0;
  ratingHover: number = 0;
  ratingComment: string = '';
  ratingAnonymous: boolean = false;
  ratingSubmitted: boolean = false;
  ratingSubmitting: boolean = false;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) { }

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.patientId = user.userId || user.id || user._id || '';
      this.patientNom = user.nom || 'Patient';
      this.groupeSanguin = user.groupeSanguin || '';
    }
    if (this.patientId) {
      this.loadAll();
    }
  }

  loadAll() {
    this.loading = true;
    this.loadDossier();
    this.loadLastPrescription();
    this.http.get<any[]>(`${environment.apiUrl}/api/rendezvous/patient/${this.patientId}`)
      .subscribe({
        next: (rdvs) => {
          this.rdvs = rdvs.sort((a, b) =>
            new Date(b.date).getTime() - new Date(a.date).getTime()
          );

          this.http.get<string[]>(`http://localhost:8080/api/ratings/rated-doctors/${this.patientId}`)
            .subscribe({
              next: (ratedDocs) => {
                this.rdvs.forEach(r => {
                  if (ratedDocs.includes(r.medecinId)) {
                    r._rated = true;
                  }
                });
                this.splitRdvs();
                this.computeStats();
                this.computeSmartBanner();
                this.computeMedecins();
                this.computeSpecialites();
                this.loading = false;
                this.cdr.detectChanges();
              },
              error: () => {
                this.splitRdvs();
                this.computeStats();
                this.computeSmartBanner();
                this.computeMedecins();
                this.computeSpecialites();
                this.loading = false;
                this.cdr.detectChanges();
              }
            });
        },
        error: () => { this.loading = false; this.cdr.detectChanges(); }
      });
  }

  splitRdvs() {
    const now = new Date();
    this.pastConfirmedRdvs = this.rdvs.filter(r => r.statut === 'CONFIRME' && new Date(r.date) < now);
    this.cancelledRdvs = this.rdvs.filter(r => r.statut === 'ANNULE');
  }

  loadLastPrescription() {
    this.http.get<any[]>(`${environment.apiUrl}/api/prescriptions/patient/${this.patientId}`)
      .subscribe({
        next: (data) => {
          if (data && data.length > 0) {
            const sorted = data.sort((a, b) =>
              new Date(b.date).getTime() - new Date(a.date).getTime()
            );
            const last = sorted[0];
            if (last.medicaments && last.medicaments.length > 0) {
              this.lastPrescriptionSuggestion = last.medicaments.join(', ');
            }
          }
          this.cdr.detectChanges();
        },
        error: () => { this.lastPrescriptionSuggestion = ''; }
      });
  }

  applySuggestion() {
    this.dossierForm.traitementActuel = this.lastPrescriptionSuggestion;
    this.cdr.detectChanges();
  }

  goToRdvFromHistorique(rdv: any, event?: Event) {
    if (event) event.stopPropagation();
    if (!rdv) return;
    this.navigateToRdvFromHistorique.emit(rdv);
  }

  loadDossier() {
    this.http.get<any>(`${environment.apiUrl}/api/dossier-medical/patient/${this.patientId}`)
      .subscribe({
        next: (data) => { this.dossier = data; this.cdr.detectChanges(); },
        error: () => { this.dossier = null; this.cdr.detectChanges(); }
      });
  }

  startEditDossier() {
    this.dossierForm = {
      allergies: this.dossier?.allergies || '',
      antecedents: this.dossier?.antecedents || '',
      traitementActuel: this.dossier?.traitementActuel || ''
    };
    this.editingDossier = true;
  }

  cancelEditDossier() { this.editingDossier = false; }

  saveDossier() {
    this.savingDossier = true;
    const payload = {
      patientNom: this.patientNom,
      groupeSanguin: this.groupeSanguin,
      allergies: this.dossierForm.allergies,
      antecedents: this.dossierForm.antecedents,
      traitementActuel: this.dossierForm.traitementActuel
    };
    this.http.put<any>(`${environment.apiUrl}/api/dossier-medical/patient/${this.patientId}`, payload)
      .subscribe({
        next: (data) => {
          this.dossier = data;
          this.editingDossier = false;
          this.savingDossier = false;
          this.cdr.detectChanges();
        },
        error: () => { this.savingDossier = false; this.cdr.detectChanges(); }
      });
  }

  hasDossierInfo(): boolean {
    return !!(this.dossier?.allergies || this.dossier?.antecedents || this.dossier?.traitementActuel);
  }

  computeSmartBanner() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    const now = new Date();
    const confirmed = this.rdvs.filter(r => r.statut === 'CONFIRME');

    const withDt = confirmed.map(r => {
      const [h, m] = (r.heure || '00:00').split(':').map(Number);
      const dt = new Date(r.date);
      dt.setHours(h, m, 0, 0);
      return { ...r, _dt: dt };
    });

    const future = withDt
      .filter(r => r._dt > now)
      .sort((a, b) => a._dt.getTime() - b._dt.getTime());

    const past = withDt
      .filter(r => r._dt <= now)
      .sort((a, b) => b._dt.getTime() - a._dt.getTime());

    if (future.length > 0) {
      this.prochainRdv = future[0];
      this.dernierRdv = null;
      this.isFuture = true;
      this.startCountdown(future[0]._dt);
    } else if (past.length > 0) {
      this.prochainRdv = null;
      this.dernierRdv = past[0];
      this.isFuture = false;
      this.startAgoTimer(past[0]._dt);
    } else {
      this.prochainRdv = null;
      this.dernierRdv = null;
    }
  }

  startCountdown(target: Date) {
    const update = () => {
      const diff = target.getTime() - new Date().getTime();
      if (diff <= 0) {
        this.countdownDisplay = 'Maintenant';
        this.countdownDaysDisplay = '00';
        this.countdownHoursDisplay = '00';
        this.countdownMinutesDisplay = '00';
        this.countdownSecondsDisplay = '00';
        clearInterval(this.timerInterval);
        setTimeout(() => this.computeSmartBanner(), 2000);
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;

      this.countdownDaysDisplay = String(days).padStart(2, '0');
      this.countdownHoursDisplay = String(hours).padStart(2, '0');
      this.countdownMinutesDisplay = String(mins).padStart(2, '0');
      this.countdownSecondsDisplay = String(secs).padStart(2, '0');

      if (days > 0) {
        this.countdownDisplay = `${days}j ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
      } else {
        this.countdownDisplay = `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
      }

      this.cdr.detectChanges();
    };
    update();
    this.timerInterval = setInterval(update, 1000);
  }

  startAgoTimer(target: Date) {
    const update = () => {
      const diff = new Date().getTime() - target.getTime();
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);

      if (days > 0) this.agoDisplay = `Il y a ${days} jour${days > 1 ? 's' : ''}`;
      else if (hours > 0) this.agoDisplay = `Il y a ${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
      else if (mins > 0) this.agoDisplay = `Il y a ${mins} minute${mins > 1 ? 's' : ''}`;
      else this.agoDisplay = `Il y a quelques instants`;

      this.cdr.detectChanges();
    };
    update();
    this.timerInterval = setInterval(update, 30000);
  }

  computeStats() {
    this.stats.total = this.rdvs.length;
    this.stats.confirmes = this.rdvs.filter(r => r.statut === 'CONFIRME').length;
    this.stats.annules = this.rdvs.filter(r => r.statut === 'ANNULE').length;
    this.stats.enAttente = this.rdvs.filter(r => r.statut === 'EN_ATTENTE').length;
    this.stats.medecinsDifferents = new Set(this.rdvs.map(r => r.medecinId)).size;
  }

  computeMedecins() {
    const map = new Map<string, any>();
    this.rdvs.forEach(r => {
      if (!map.has(r.medecinId)) {
        map.set(r.medecinId, {
          medecinId: r.medecinId, medecinNom: r.medecinNom,
          specialite: r.specialite, count: 0, confirmes: 0, lastDate: r.date
        });
      }
      const m = map.get(r.medecinId);
      m.count++;
      if (r.statut === 'CONFIRME') m.confirmes++;
      if (r.date > m.lastDate) m.lastDate = r.date;
    });
    this.medecinsList = Array.from(map.values()).sort((a, b) => b.confirmes - a.confirmes);
    this.medecinTraitant = this.medecinsList[0] || null;
  }

  computeSpecialites() {
    const map = new Map<string, number>();
    this.rdvs.filter(r => r.statut === 'CONFIRME').forEach(r => {
      const s = r.specialite || 'Général';
      map.set(s, (map.get(s) || 0) + 1);
    });
    const total = this.stats.confirmes || 1;
    this.specialitesSummary = Array.from(map.entries())
      .map(([name, count]) => ({ name, count, percent: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count);
  }

  getRdvsByMonth(): any[] {
    const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    const results: any[] = [];
    const now = new Date();

    // Create map of existing data
    const dataMap = new Map<string, number>();
    this.rdvs.filter(r => r.statut === 'CONFIRME').forEach(r => {
      const d = new Date(r.date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      dataMap.set(key, (dataMap.get(key) || 0) + 1);
    });

    // Generate last 6 months (including current)
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const count = dataMap.get(key) || 0;
      results.push({
        label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
        count: count
      });
    }

    return results;
  }

  getMaxMonthCount(): number {
    const m = this.getRdvsByMonth();
    return m.length ? Math.max(...m.map(x => x.count), 1) : 1;
  }

  printDossier() {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;

    const rdvRows = this.rdvs.slice(0, 20).map(r => `
      <tr>
        <td>${this.formatDateLong(r.date)}</td>
        <td>Dr. ${r.medecinNom}</td>
        <td>${r.specialite || '—'}</td>
        <td>${r.heure || '—'}</td>
        <td><span class="badge-${r.statut.toLowerCase()}">${r.statut === 'CONFIRME' ? '✅ Confirmé' :
        r.statut === 'EN_ATTENTE' ? '⏳ En attente' : '❌ Annulé'
      }</span></td>
      </tr>`).join('');

    const specRows = this.specialitesSummary.map(s =>
      `<li><strong>${s.name}</strong> — ${s.count} consultation(s)</li>`).join('');

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/>
<title>Dossier Médical — ${this.patientNom}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Segoe UI',Arial,sans-serif;color:#1a1a1a;padding:40px;background:white}
  .header{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:24px;border-bottom:3px solid #667eea;margin-bottom:32px}
  .patient-block h1{font-size:24px;font-weight:800;color:#667eea;margin-bottom:4px}
  .patient-block p{font-size:13px;color:#666;margin-bottom:2px}
  .logo-title{font-size:18px;font-weight:800;color:#667eea;text-align:right}
  .logo-sub{font-size:11px;color:#aaa;margin-top:2px;text-align:right}
  .print-date{font-size:11px;color:#bbb;margin-top:6px;text-align:right}
  .badges{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}
  .badge{padding:4px 14px;border-radius:20px;font-size:12px;font-weight:700}
  .badge-blood{background:#fff0f0;color:#c0392b;border:1px solid #fde0e0}
  .badge-doc{background:#f0f4ff;color:#667eea;border:1px solid #d0d9ff}
  .stats-row{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:32px}
  .stat-box{text-align:center;padding:18px;background:#fafafa;border-radius:10px;border-top:3px solid #667eea}
  .stat-box .num{font-size:28px;font-weight:900;color:#333}
  .stat-box .lbl{font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-top:4px}
  .medical-info{background:#f8f9ff;border:1px solid #dde3ff;border-left:4px solid #667eea;border-radius:10px;padding:16px 20px;margin-bottom:24px}
  .medical-info h3{font-size:13px;font-weight:800;color:#667eea;text-transform:uppercase;letter-spacing:.5px;margin-bottom:12px}
  .mi-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .mi-item .label{font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px}
  .mi-item .value{font-size:13px;color:#333;font-weight:600}
  .section{margin-bottom:30px}
  .section h2{font-size:15px;font-weight:800;color:#667eea;text-transform:uppercase;letter-spacing:.8px;margin-bottom:14px;padding-bottom:8px;border-bottom:2px solid #f0f0f0}
  .medecin-traitant{background:#f8f9ff;border:1px solid #dde3ff;border-left:4px solid #667eea;border-radius:10px;padding:16px 20px;margin-bottom:24px}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{background:#667eea;color:white;padding:10px 12px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
  td{padding:10px 12px;border-bottom:1px solid #f5f5f5}
  tr:nth-child(even) td{background:#fafafa}
  .badge-confirme{background:#e8f5e9;color:#4caf50;padding:2px 10px;border-radius:10px;font-size:11px;font-weight:700}
  .badge-annule{background:#ffebee;color:#f44336;padding:2px 10px;border-radius:10px;font-size:11px;font-weight:700}
  .badge-en_attente{background:#fff3e0;color:#ff9800;padding:2px 10px;border-radius:10px;font-size:11px;font-weight:700}
  ul{padding-left:20px}
  ul li{font-size:14px;color:#444;margin-bottom:6px}
  .footer{margin-top:40px;padding-top:20px;border-top:2px solid #f5f5f5;display:flex;justify-content:space-between;font-size:11px;color:#bbb}
  @media print{body{padding:20px}@page{margin:1.5cm}}
</style></head><body>
  <div class="header">
    <div class="patient-block">
      <h1>${this.patientNom}</h1>
      <p>Dossier Médical — Smart Healthcare</p>
      <div class="badges">
        ${this.groupeSanguin ? `<span class="badge badge-blood">🩸 Groupe ${this.groupeSanguin}</span>` : ''}
        ${this.medecinTraitant ? `<span class="badge badge-doc">👨‍⚕️ Dr. ${this.medecinTraitant.medecinNom}</span>` : ''}
      </div>
    </div>
    <div>
      <div class="logo-title">🏥 Smart Healthcare</div>
      <div class="logo-sub">Plateforme de santé numérique</div>
      <div class="print-date">Imprimé le ${this.formatDateLong(todayStr)}</div>
    </div>
  </div>
  <div class="stats-row">
    <div class="stat-box"><div class="num">${this.stats.total}</div><div class="lbl">Total RDVs</div></div>
    <div class="stat-box"><div class="num">${this.stats.confirmes}</div><div class="lbl">Confirmés</div></div>
    <div class="stat-box"><div class="num">${this.stats.annules}</div><div class="lbl">Annulés</div></div>
    <div class="stat-box"><div class="num">${this.stats.medecinsDifferents}</div><div class="lbl">Médecins vus</div></div>
  </div>
  ${this.dossier && (this.dossier.allergies || this.dossier.antecedents || this.dossier.traitementActuel) ? `
  <div class="medical-info">
    <h3>📋 Informations Médicales</h3>
    <div class="mi-grid">
      <div class="mi-item"><div class="label">⚠️ Allergies</div><div class="value">${this.dossier.allergies || '—'}</div></div>
      <div class="mi-item"><div class="label">📋 Antécédents</div><div class="value">${this.dossier.antecedents || '—'}</div></div>
      <div class="mi-item"><div class="label">💊 Traitement actuel</div><div class="value">${this.dossier.traitementActuel || '—'}</div></div>
    </div>
  </div>` : ''}
  ${this.medecinTraitant ? `
  <div class="medecin-traitant">
    <div style="font-size:11px;color:#aaa;text-transform:uppercase;margin-bottom:6px">👨‍⚕️ Médecin traitant</div>
    <div style="font-size:17px;font-weight:800;color:#333">Dr. ${this.medecinTraitant.medecinNom}</div>
    <div style="font-size:13px;color:#888;margin-top:2px">${this.medecinTraitant.specialite} · ${this.medecinTraitant.confirmes} consultation(s)</div>
  </div>` : ''}
  <div class="section"><h2>🩺 Spécialités consultées</h2><ul>${specRows}</ul></div>
  <div class="section">
    <h2>🕒 Historique des Rendez-vous</h2>
    <table>
      <thead><tr><th>Date</th><th>Médecin</th><th>Spécialité</th><th>Heure</th><th>Statut</th></tr></thead>
      <tbody>${rdvRows}</tbody>
    </table>
  </div>
  <div class="footer">
    <div>Smart Healthcare © ${new Date().getFullYear()}</div>
    <div>Document confidentiel généré par le patient</div>
  </div>
  <script>window.onload=()=>{window.print();window.close()}</script>
</body></html>`;

    win.document.write(html);
    win.document.close();
  }

  formatHeure(h: string): string { return h || '--:--'; }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    return `${d.getDate()} ${mois[d.getMonth()]}`;
  }

  formatDateLong(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const jours = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    return `${jours[d.getDay()]} ${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
  }

  getSpecIcon(spec: string): SafeHtml {
    const s = (spec || '').toLowerCase();
    let svg = '';
    if (s.includes('cardio')) svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
    else if (s.includes('dent')) svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>';
    else if (s.includes('derm')) svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>';
    else if (s.includes('péd') || s.includes('ped')) svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/><path d="M10 15.5c.5.8 1 1.2 2 1.2s1.5-.4 2-1.2"/></svg>';
    else if (s.includes('gastro')) svg = '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z"/></svg>';
    else svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>';
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  getHeroGradientForRating(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio')) return 'linear-gradient(145deg, #ff6b6b, #c0392b)';
    if (s.includes('dent')) return 'linear-gradient(145deg, #4facfe, #00c6fb)';
    if (s.includes('derm')) return 'linear-gradient(145deg, #ff8c42, #c94b0a)';
    if (s.includes('ped')) return 'linear-gradient(145deg, #ffca28, #ff8f00)';
    return 'linear-gradient(145deg, #667eea, #764ba2)';
  }

  // --- Missing helpers ---
  getInitial(name: string): string {
    return name ? name.charAt(0).toUpperCase() : 'P';
  }

  getYearsActive(): string {
    return '2 ans'; // Mock or compute from first RDV
  }

  getSpecialiteColor(i: number): string {
    const colors = ['#667eea', '#764ba2', '#ff6b6b', '#4facfe', '#43e97b'];
    return colors[i % colors.length];
  }

  openRdv(rdv: any) {
    this.selectedRdv = rdv;
  }

  closeRdv() {
    this.selectedRdv = null;
  }

  getDay(dateStr: string): string {
    return dateStr ? new Date(dateStr).getDate().toString() : '';
  }

  getMonth(dateStr: string): string {
    if (!dateStr) return '';
    const months = ['JAN', 'FEV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOU', 'SEP', 'OCT', 'NOV', 'DEC'];
    return months[new Date(dateStr).getMonth()];
  }

  getSpecGradient(spec: string): string {
    return this.getHeroGradientForRating(spec);
  }

  // --- Rating Logic ---
  openRateModal(rdv: any, isUpdate: boolean = false) {
    this.selectedRdvForRating = rdv;
    this.ratingStars = 0;
    this.ratingHover = 0;
    this.ratingComment = '';
    this.ratingAnonymous = false;
    this.ratingSubmitted = false;
    this.showRateModal = true;
  }

  closeRateModal() {
    this.showRateModal = false;
    this.selectedRdvForRating = null;
  }

  setRatingStar(s: number) {
    this.ratingStars = s;
    this.cdr.detectChanges();
  }

  setRatingHover(s: number) {
    this.ratingHover = s;
    this.cdr.detectChanges();
  }

  clearRatingHover() {
    this.ratingHover = 0;
    this.cdr.detectChanges();
  }

  getStarClass(s: number): string {
    const active = (this.ratingHover || this.ratingStars) >= s;
    return active ? 'rating-star active' : 'rating-star';
  }

  getRatingLabel(stars: number): string {
    const labels = ['', 'Médiocre', 'Passable', 'Bien', 'Très bien', 'Excellent'];
    return labels[stars] || '';
  }

  submitRating(anonymous: boolean) {
    if (!this.selectedRdvForRating || this.ratingStars === 0) return;
    this.ratingSubmitting = true;

    const payload = {
      medecinId: this.selectedRdvForRating.medecinId,
      patientId: this.patientId,
      patientNom: this.patientNom,
      rdvId: this.selectedRdvForRating.id,
      stars: this.ratingStars,
      comment: this.ratingComment,
      anonymous: anonymous
    };

    this.http.post(`${environment.apiUrl}/api/ratings`, payload).subscribe({
      next: () => {
        this.ratingSubmitting = false;
        this.ratingSubmitted = true;
        if (this.selectedRdvForRating) {
          this.selectedRdvForRating._rated = true;
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.ratingSubmitting = false;
        console.error("Rating error:", err);
        alert("Une erreur est survenue lors de l'envoi de votre avis : " + (err.error?.text || err.error || err.message || "Erreur serveur"));
        this.cdr.detectChanges();
      }
    });
  }
}
