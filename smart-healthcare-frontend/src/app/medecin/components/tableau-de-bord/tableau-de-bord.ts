import { Component, OnInit, ChangeDetectorRef, ViewEncapsulation, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

@Component({
  selector: 'app-tableau-de-bord',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule],
  templateUrl: './tableau-de-bord.html',
  styleUrl: './tableau-de-bord.css'
})
export class TableauDeBordComponent implements OnInit {
  @Output() navigateTo = new EventEmitter<string>();

  medecinId: string = '';

  goToValidation() {
    this.navigateTo.emit('rdv');
  }
  medecinNom: string = '';
  medecinSpecialite: string = '';
  allRdvs: any[] = [];
  todayRdvs: any[] = [];
  pendingCount: number = 0;
  confirmedCount: number = 0;
  totalPatients: number = 0;
  todayLabel: string = '';

  // Absence modal
  showAbsenceModal: boolean = false;
  showAbsenceSuccess: boolean = false;
  absenceModalRdv: any = null;
  absenceModalData: { currentStrikes: number, historyCount: number, maxStrikes: number, banMonths: number } | null = null;
  absenceSuccessInfo: { patientName: string, absences: number, isBanned: boolean, banMonths: number } | null = null;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.medecinId  = user.userId || user.id || user._id || '';
      this.medecinNom = user.nom || '';
      this.medecinSpecialite = user.specialite || user.specialty || '';
    }
    this.setTodayLabel();

    if (this.medecinId) {
      this.http.get<any>(`http://localhost:8080/api/medecins/${this.medecinId}`)
        .subscribe({
          next: (medecin) => {
            this.medecinSpecialite = medecin.specialite || medecin.specialty || '';
            this.cdr.detectChanges();
          },
          error: (err) => {
            console.warn('[TDB] Direct fetch failed, trying list...', err);
            this.http.get<any[]>('http://localhost:8080/api/medecins').subscribe({
              next: (list) => {
                const found = list.find(m => m.id === this.medecinId || m.userId === this.medecinId || m._id === this.medecinId);
                if (found) {
                  this.medecinSpecialite = found.specialite || found.specialty || '';
                  this.cdr.detectChanges();
                }
              },
              error: () => console.error('[TDB] Could not fetch specialite from any endpoint')
            });
          }
        });
    }

    this.loadStats();
  }

  setTodayLabel() {
    const now   = new Date();
    const jours = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
    const mois  = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    this.todayLabel = `${jours[now.getDay()]} ${now.getDate()} ${mois[now.getMonth()]} ${now.getFullYear()}`;
  }

  loadStats() {
    if (!this.medecinId) return;
    this.http.get<any[]>(`http://localhost:8080/api/rendezvous/medecin/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          this.allRdvs        = data.filter(r => r.patientId !== this.medecinId);
          const today = new Date();
          const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
          this.todayRdvs      = this.allRdvs.filter(r => r.statut === 'CONFIRME' && r.date === todayStr);
          this.pendingCount   = this.allRdvs.filter(r => r.statut === 'EN_ATTENTE').length;
          this.confirmedCount = this.allRdvs.filter(r => r.statut === 'CONFIRME').length;
          this.totalPatients  = new Set(this.allRdvs.map(r => r.patientId)).size;
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur stats:', err)
      });
  }

  getGreeting(): string {
    const h = new Date().getHours();
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  getUpcomingRdvs(): any[] {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return this.allRdvs
      .filter(r => r.statut === 'CONFIRME' && r.date > todayStr)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  getRecentActivity(): any[] {
    return [...this.allRdvs].sort((a, b) => {
      const da = a.date + (a.heure || '');
      const db = b.date + (b.heure || '');
      return db.localeCompare(da);
    });
  }

  getConfirmationRate(): string {
    if (this.allRdvs.length === 0) return '0%';
    return Math.round((this.confirmedCount / this.allRdvs.length) * 100) + '%';
  }

  getThisWeekCount(): number {
    const now    = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - now.getDay() + 1);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sunday = new Date(monday.getTime() + 6 * 86400000);
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
    return this.allRdvs.filter(r => r.date >= mondayStr && r.date <= sundayStr).length;
  }

  getCancelledCount(): number {
    return this.allRdvs.filter(r => r.statut === 'ANNULE').length;
  }

  formatHeure(heure: string): string { return heure || '--:--'; }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    const d    = new Date(dateStr);
    return `${d.getDate()} ${mois[d.getMonth()]}`;
  }

  formatDateFull(dateStr: string): string {
    if (!dateStr) return '';
    const jours = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
    const mois  = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    const d     = new Date(dateStr);
    return `${jours[d.getDay()]} ${d.getDate()} ${mois[d.getMonth()]}`;
  }

  isToday(dateStr: string): boolean {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return dateStr === todayStr;
  }

  isFuture(dateStr: string): boolean {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return dateStr > todayStr;
  }

  /** Returns the raw RGB color string for the current specialty */
  private getSpecColor(): string {
    const s = (this.medecinSpecialite || '').toLowerCase();
    if (s.includes('cardio'))                              return '255, 107, 107';  // red
    if (s.includes('dent'))                               return '79, 172, 254';   // sky blue
    if (s.includes('derm'))                               return '255, 140, 66';   // orange
    if (s.includes('péd') || s.includes('ped'))           return '255, 202, 40';   // amber
    if (s.includes('général') || s.includes('general'))   return '67, 233, 123';   // green
    if (s.includes('gynéc') || s.includes('gynec'))       return '240, 98, 146';   // pink
    if (s.includes('neuro'))                              return '124, 77, 255';   // violet
    if (s.includes('ophtalm'))                            return '206, 147, 216';  // lavender
    if (s.includes('orthop'))                             return '38, 198, 218';   // teal
    if (s.includes('psychi'))                             return '144, 164, 174';  // slate
    // ── 6 new specialties ──
    if (s.includes('orl'))                                return '250, 204, 21';   // gold
    if (s.includes('urol'))                               return '96, 165, 250';   // blue
    if (s.includes('endocrin'))                           return '251, 191, 36';   // yellow
    if (s.includes('rhumato'))                            return '167, 139, 250';  // purple
    if (s.includes('gastro'))                             return '251, 113, 133';  // salmon
    if (s.includes('pneumo'))                             return '94, 234, 212';   // teal-green
    return '102, 126, 234';  // default indigo
  }

  signalerAbsence(rdv: any) { this.openAbsenceModal(rdv); }

  openAbsenceModal(rdv: any) {
    if (!rdv || !rdv.id) return;
    this.absenceModalRdv = rdv;
    this.http.get<any>(`http://localhost:8080/api/users/${rdv.patientId}`).subscribe({
      next: (patient) => {
        const currentStrikes = (patient.absencesNonJustifiees || 0) + 1;
        this.http.get<any>('http://localhost:8080/api/system-config/global').subscribe({
          next: (cfg) => {
            this.absenceModalData = { currentStrikes, historyCount: patient.absencesNonJustifiees || 0, maxStrikes: cfg.sanctionsAbsence || 3, banMonths: cfg.dureeBlocageAbsence || 6 };
            this.showAbsenceModal = true; this.cdr.detectChanges();
          },
          error: () => { this.absenceModalData = { currentStrikes, historyCount: patient.absencesNonJustifiees || 0, maxStrikes: 3, banMonths: 6 }; this.showAbsenceModal = true; this.cdr.detectChanges(); }
        });
      },
      error: () => { this.absenceModalData = { currentStrikes: 1, historyCount: 0, maxStrikes: 3, banMonths: 6 }; this.showAbsenceModal = true; this.cdr.detectChanges(); }
    });
  }

  closeAbsenceModal() {
    this.showAbsenceModal = false; this.absenceModalRdv = null; this.absenceModalData = null;
    this.cdr.detectChanges();
  }

  confirmAbsence() {
    const rdv = this.absenceModalRdv;
    const data = this.absenceModalData;
    if (!rdv || !data) return;

    this.http.put(`http://localhost:8080/api/rendezvous/${rdv.id}/absent`, {}).subscribe({
      next: () => {
        // Immediate visual feedback (blackout)
        rdv.statut = 'ABSENT';

        // Prepare success modal info
        this.absenceSuccessInfo = {
          patientName: rdv.patientNom,
          absences: data.currentStrikes,
          isBanned: data.currentStrikes >= data.maxStrikes,
          banMonths: data.banMonths
        };

        this.loadStats();
        this.closeAbsenceModal();
        this.showAbsenceSuccess = true;
        this.cdr.detectChanges();
      },
      error: (err) => { 
        console.error(err); 
        this.closeAbsenceModal(); 
      }
    });
  }

  closeAbsenceSuccess() {
    this.showAbsenceSuccess = false;
    this.absenceSuccessInfo = null;
    this.cdr.detectChanges();
  }

  /** Radial wash from the icon's color across the right side of the banner */
  getBannerWash(): string {
    const c = this.getSpecColor();
    return `radial-gradient(ellipse at 100% 50%, rgba(${c}, 0.18) 0%, rgba(${c}, 0.07) 45%, transparent 75%)`;
  }

  /** CSS filter drop-shadow in the specialty color — powers the aurora glow */
  getIconGlow(): string {
    const c = this.getSpecColor();
    return `drop-shadow(0 0 18px rgba(${c}, 0.9)) drop-shadow(0 0 40px rgba(${c}, 0.5)) drop-shadow(0 0 70px rgba(${c}, 0.25))`;
  }

  getSpecIcon(): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._getRawSvg(this.medecinSpecialite));
  }

  private _getRawSvg(specialite: string): string {
    if (!specialite) return this._svgDefault();
    const s = specialite.toLowerCase();

    /* ── existing specialties ─────────────────────────────────────── */

    if (s.includes('cardio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

    if (s.includes('dent'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>`;

    if (s.includes('derm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;

    if (s.includes('péd') || s.includes('ped'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/><circle cx="10" cy="12" r="0.8" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="0.8" fill="currentColor" stroke="none"/><path d="M10 15.5c.5.8 1 1.2 2 1.2s1.5-.4 2-1.2"/></svg>`;

    if (s.includes('général') || s.includes('general') || s.includes('interne'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;

    if (s.includes('gynéc') || s.includes('gynec'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>`;

    if (s.includes('neuro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;

    if (s.includes('ophtalm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

    if (s.includes('orthop'))
      return `<span style="font-size:52px;line-height:1;display:flex;align-items:center;justify-content:center;">🦴</span>`;

    if (s.includes('psychi'))
      return `<span style="font-size:52px;line-height:1;display:flex;align-items:center;justify-content:center;">💭</span>`;

    /* ── 6 new specialties — 100x100 viewBox ─────────────────────── */

    // ORL — exact confirmed design
    if (s.includes('orl'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73" fill="none"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79" fill="none"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/><path d="M36 50 C33 53 33 62 36 66 C38 68 44 68 44 65" fill="none"/><path d="M47 86 C45 90 46 97 50 97 C54 97 56 91 54 86" fill="none"/></svg>`;

    // Urologie — untouched original
    if (s.includes('urol'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M28 43 C32 46 32 55 28 58" stroke-width="2.8"/><path d="M30 50 Q38 50 40 62 L40 78"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M72 43 C68 46 68 55 72 58" stroke-width="2.8"/><path d="M70 50 Q62 50 60 62 L60 78"/><path d="M40 78 C40 90 44 96 50 96 C56 96 60 90 60 78" fill="currentColor" fill-opacity="0.18"/></svg>`;

    // Endocrinologie — untouched original
    if (s.includes('endocrin'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42" fill="none"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72" fill="none"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72" fill="none"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;

    // Rhumatologie — spine (confirmed)
    if (s.includes('rhumato'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3" stroke-linecap="round"/><path d="M70 11 L80 11" stroke-width="3" stroke-linecap="round"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3" stroke-linecap="round"/><path d="M72 27 L82 27" stroke-width="3" stroke-linecap="round"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3" stroke-linecap="round"/><path d="M74 43 L84 43" stroke-width="3" stroke-linecap="round"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5" stroke-linecap="round"/><path d="M75 59.5 L87 59.5" stroke-width="3.5" stroke-linecap="round"/><line x1="12" y1="54" x2="7" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="12" y1="65" x2="7" y2="70" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="54" x2="93" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="65" x2="93" y2="70" stroke-width="2.2" stroke-linecap="round"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M27 76 L17 76" stroke-width="3" stroke-linecap="round"/><path d="M73 76 L83 76" stroke-width="3" stroke-linecap="round"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/><line x1="33" y1="17" x2="67" y2="17" stroke-width="1.2" opacity="0.4"/><line x1="31" y1="33" x2="69" y2="33" stroke-width="1.2" opacity="0.4"/><line x1="29" y1="49" x2="71" y2="49" stroke-width="1.2" opacity="0.4"/><line x1="28" y1="66" x2="72" y2="66" stroke-width="1.2" opacity="0.4"/><line x1="30" y1="82" x2="70" y2="82" stroke-width="1.2" opacity="0.4"/></svg>`;

    // Gastro — centered V2
    if (s.includes('gastro'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/><path d="M23 50 C31 47 39 49 42 56" stroke-width="2.2" opacity="0.8"/><path d="M23 64 C31 61 39 63 42 70" stroke-width="2.2" opacity="0.8"/></svg>`;

    // Pneumologie — untouched original
    if (s.includes('pneumo'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 8 L50 30"/><path d="M50 30 C50 30 42 32 36 38"/><path d="M50 30 C50 30 58 32 64 38"/><path d="M36 38 C28 42 20 50 18 60 C16 70 20 80 26 86 C30 90 35 91 39 89 C43 87 46 82 46 76 L46 42 C42 40 39 38 36 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M21 66 C30 62 40 66 44 78" stroke-width="2.2" opacity="0.7"/><path d="M64 38 C72 42 80 50 82 60 C84 70 80 80 74 86 C70 90 65 91 61 89 C57 87 54 82 54 76 L54 42 C58 40 61 38 64 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M79 66 C70 62 60 66 56 78" stroke-width="2.2" opacity="0.7"/><path d="M78 52 C70 50 60 51 56 58" stroke-width="1.8" opacity="0.5"/></svg>`;

    return this._svgDefault();
  }

  private _svgDefault(): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
  }
}