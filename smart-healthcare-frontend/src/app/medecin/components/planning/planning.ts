import { Component, OnInit, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { SystemConfig, SystemConfigService } from '../../../shared/services/system-config.service';
import { from, of } from 'rxjs';
import { concatMap, catchError } from 'rxjs/operators';

interface WeekDayTemplate {
  label: string;
  key: string;       // matches joursActifs key: 'lundi','mardi',...
  dayIndex: number;  // JS getDay(): 0=Sun,1=Mon,...
  from: string;
  to: string;
  active: boolean;   // driven by admin config joursActifs
}

@Component({
  selector: 'app-planning',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './planning.html',
  styleUrl: './planning.css'
})
export class PlanningComponent implements OnInit {

  @Output() navigateTo = new EventEmitter<any>();

  medecinId: string = '';
  medecinNom: string = '';
  currentDate: Date = new Date();
  calendarDays: any[] = [];
  disponibilites: any[] = [];
  selectedDay: any = null;
  showSlotModal: boolean = false;
  toast: any = null;
  approvedExceptions: any[] = [];

  // System config (loaded from admin settings)
  sysConfig: SystemConfig = this.getDefaultSysConfig();

  // All possible 30-min slots (will be filtered by sysConfig hours + duration)
  allSlots: string[] = [];
  selectedSlots: string[] = [];

  // ── Modèle Hebdomadaire ──
  templateOpen = false; // CLOSED by default

  weekTemplate: WeekDayTemplate[] = [
    { label: 'Lundi', key: 'lundi', dayIndex: 1, from: '08:00', to: '17:00', active: true },
    { label: 'Mardi', key: 'mardi', dayIndex: 2, from: '08:00', to: '17:00', active: true },
    { label: 'Mercredi', key: 'mercredi', dayIndex: 3, from: '08:00', to: '17:00', active: true },
    { label: 'Jeudi', key: 'jeudi', dayIndex: 4, from: '08:00', to: '17:00', active: true },
    { label: 'Vendredi', key: 'vendredi', dayIndex: 5, from: '08:00', to: '17:00', active: true },
    { label: 'Samedi', key: 'samedi', dayIndex: 6, from: 'Fermé', to: 'Fermé', active: false },
    { label: 'Dimanche', key: 'dimanche', dayIndex: 0, from: 'Fermé', to: 'Fermé', active: false },
  ];

  // Full list of selectable times (built from sysConfig)
  timeOptions: string[] = [];

  // Apply panel
  applyMode: 'weeks' | 'months' | 'range' | 'years' = 'weeks';
  applyWeeks = 4;
  applyMonths = 1;
  applyYears = 1;
  rangeFrom = '';
  rangeTo = '';

  // Intelligent suggestion popup
  showSuggestion = false;
  suggestionDay: WeekDayTemplate | null = null;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private configService: SystemConfigService
  ) { }

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const u = JSON.parse(userStr);
      this.medecinId = u.userId || u.id || u._id || '';
      this.medecinNom = u.nom || 'Docteur';
    }
    this.loadSysConfig();
    this.initRangeDates();
  }

  // ──────────────────────────────────────────────
  // SYSTEM CONFIG
  // ──────────────────────────────────────────────

  private getDefaultSysConfig(): SystemConfig {
    return {
      delaiAnnulation: 24,
      heureOuverture: '08:00',
      heureFermeture: '17:00',
      joursActifs: { lundi: true, mardi: true, mercredi: true, jeudi: true, vendredi: true, samedi: false, dimanche: false },
      dureeCreneau: 30,
      modeMaintenance: false,
      messageMaintenance: '',
      delaiAvantPriseRdv: 2,
      maxRdvActifsPatient: 2,
      sanctionsAbsence: 3
    };
  }

  loadSysConfig() {
    this.configService.getConfig().subscribe({
      next: (cfg) => {
        this.sysConfig = cfg;
        this.applyConfigToTemplate();
        this.buildTimeOptions();
        this.loadTemplateFromStorage();
        this.loadDisponibilites();
        this.loadExceptions();
        this.cdr.detectChanges();
      },
      error: () => {
        // Use defaults
        this.applyConfigToTemplate();
        this.buildTimeOptions();
        this.loadTemplateFromStorage();
        this.loadDisponibilites();
        this.loadExceptions();
        this.cdr.detectChanges();
      }
    });
  }

  /** Sync the weekTemplate active flags from admin config joursActifs */
  applyConfigToTemplate() {
    const ja = this.sysConfig.joursActifs || {};
    this.weekTemplate.forEach(day => {
      day.active = !!ja[day.key];
      if (!day.active) {
        day.from = 'Fermé';
        day.to = 'Fermé';
      } else {
        if (day.from === 'Fermé') {
          day.from = this.sysConfig.heureOuverture;
          day.to = this.sysConfig.heureFermeture;
        } else {
          // Clamp existing values to clinic hours
          if (day.from < this.sysConfig.heureOuverture) day.from = this.sysConfig.heureOuverture;
          if (day.to > this.sysConfig.heureFermeture) day.to = this.sysConfig.heureFermeture;
          if (day.from > this.sysConfig.heureFermeture) {
             day.from = this.sysConfig.heureOuverture;
             day.to = this.sysConfig.heureFermeture;
          }
        }
      }
    });
  }

  /** Build the selectable time list from clinic open→close, step = dureeCreneau */
  buildTimeOptions() {
    const open = this.sysConfig.heureOuverture || '08:00';
    const close = this.sysConfig.heureFermeture || '17:00';
    const step = this.sysConfig.dureeCreneau || 30;

    const [oh, om] = open.split(':').map(Number);
    const [ch, cm] = close.split(':').map(Number);
    let cur = oh * 60 + om;
    const end = ch * 60 + cm;

    this.timeOptions = [];
    while (cur <= end) {
      const h = Math.floor(cur / 60);
      const m = cur % 60;
      this.timeOptions.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      cur += step;
    }

    // Also rebuild allSlots for the slot picker modal
    this.allSlots = [...this.timeOptions].filter(t => t < close);
  }

  // ──────────────────────────────────────────────
  // TEMPLATE LOGIC
  // ──────────────────────────────────────────────

  toggleTemplate() { this.templateOpen = !this.templateOpen; }

  /** Time options that come AFTER `from` */
  timeOptionsTo(from: string): string[] {
    if (!from || from === 'Fermé') return this.timeOptions;
    return this.timeOptions.filter(t => t > from);
  }

  max(a: number, b: number) { return Math.max(a, b); }

  /**
   * Called when user changes Lundi (dayIndex=1) FROM or TO.
   * Shows the intelligent suggestion to apply same hours to other weekdays.
   */
  onDayFromChange(day: WeekDayTemplate) {
    if (day.from === 'Fermé') { day.to = 'Fermé'; }
    // Only trigger suggestion for Lundi
    if (day.key === 'lundi' && day.from !== 'Fermé' && day.to && day.to !== 'Fermé') {
      this.suggestionDay = day;
      this.showSuggestion = true;
    }
    this.cdr.detectChanges();
  }

  onDayToChange(day: WeekDayTemplate) {
    if (day.key === 'lundi' && day.from !== 'Fermé' && day.to && day.to !== 'Fermé') {
      this.suggestionDay = day;
      this.showSuggestion = true;
    }
    this.cdr.detectChanges();
  }

  /** Apply Lundi's hours to all active weekdays (Mon–Fri) */
  applySuggestionToWeekdays() {
    if (!this.suggestionDay) return;
    const { from, to } = this.suggestionDay;
    this.weekTemplate.forEach(d => {
      if (d.active && d.key !== 'samedi' && d.key !== 'dimanche') {
        d.from = from;
        d.to = to;
      }
    });
    this.showSuggestion = false;
    this.showToast('success', '✅ Horaires appliqués à tous les jours de semaine !');
  }

  dismissSuggestion() {
    this.showSuggestion = false;
    this.suggestionDay = null;
  }

  get computedRangeLabel(): string {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let end: Date;
    if (this.applyMode === 'weeks') {
      end = new Date(today); end.setDate(end.getDate() + this.applyWeeks * 7 - 1);
    } else if (this.applyMode === 'months') {
      end = new Date(today); end.setMonth(end.getMonth() + this.applyMonths); end.setDate(end.getDate() - 1);
    } else if (this.applyMode === 'years') {
      end = new Date(today); end.setFullYear(end.getFullYear() + this.applyYears); end.setDate(end.getDate() - 1);
    } else { return ''; }
    return `${this.fmt(today)} → ${this.fmt(end)}`;
  }

  fmt(d: Date): string { return this.toDateString(d); }

  saveTemplate() {
    localStorage.setItem('weekTemplate', JSON.stringify(this.weekTemplate));
    this.showToast('success', '🗓️ Modèle sauvegardé !');
  }

  loadTemplateFromStorage() {
    const saved = localStorage.getItem('weekTemplate');
    if (!saved) return;
    try {
      const parsed: WeekDayTemplate[] = JSON.parse(saved);
      parsed.forEach(s => {
        const match = this.weekTemplate.find(w => w.dayIndex === s.dayIndex);
        if (match && match.active) { 
           match.from = s.from; 
           match.to = s.to;
           // Ensure loaded values respect system configuration limits
           if (match.from !== 'Fermé') {
             if (match.from < this.sysConfig.heureOuverture) match.from = this.sysConfig.heureOuverture;
             if (match.to > this.sysConfig.heureFermeture) match.to = this.sysConfig.heureFermeture;
             if (match.from >= this.sysConfig.heureFermeture) {
                match.from = this.sysConfig.heureOuverture;
                match.to = this.sysConfig.heureFermeture;
             }
           }
        }
      });
    } catch { }
  }

  initRangeDates() {
    const today = new Date();
    this.rangeFrom = this.fmt(today);
    const end = new Date(today); end.setDate(end.getDate() + 27);
    this.rangeTo = this.fmt(end);
  }

  private slotsInRange(fromTime: string, toTime: string): string[] {
    if (!fromTime || !toTime || fromTime === 'Fermé' || toTime === 'Fermé') return [];
    const step = this.sysConfig.dureeCreneau || 30;
    const [fh, fm] = fromTime.split(':').map(Number);
    const [th, tm] = toTime.split(':').map(Number);
    const slots: string[] = [];
    let cur = fh * 60 + fm;
    const endMin = th * 60 + tm;
    while (cur < endMin) {
      const h = Math.floor(cur / 60);
      const m = cur % 60;
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      cur += step;
    }
    return slots;
  }

  applyTemplate() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let startDate = new Date(today);
    let endDate: Date;

    if (this.applyMode === 'weeks') {
      endDate = new Date(today); endDate.setDate(endDate.getDate() + this.applyWeeks * 7 - 1);
    } else if (this.applyMode === 'months') {
      endDate = new Date(today); endDate.setMonth(endDate.getMonth() + this.applyMonths); endDate.setDate(endDate.getDate() - 1);
    } else if (this.applyMode === 'years') {
      endDate = new Date(today); endDate.setFullYear(endDate.getFullYear() + this.applyYears); endDate.setDate(endDate.getDate() - 1);
    } else {
      if (!this.rangeFrom || !this.rangeTo) { this.showToast('error', 'Veuillez sélectionner une plage'); return; }
      startDate = new Date(this.rangeFrom); endDate = new Date(this.rangeTo);
    }

    if (startDate > endDate) { this.showToast('error', 'Date de début doit être avant la date de fin'); return; }

    const payloads: any[] = [];
    const cur = new Date(startDate);
    while (cur <= endDate) {
      const dayOfWeek = cur.getDay();
      const dateStr = this.fmt(cur);
      const exception = this.approvedExceptions.find(e => e.details?.date === dateStr);

      if (exception) {
        // Exception day: use approved hours
        const creneaux = this.slotsInRange(exception.details.heureDebut, exception.details.heureFin);
        if (creneaux.length > 0) {
          payloads.push({ medecinId: this.medecinId, date: dateStr, creneaux });
        }
      } else {
        // Normal day: use weekly template
        const tpl = this.weekTemplate.find(w => w.dayIndex === dayOfWeek);
        if (tpl && tpl.active) {
          const creneaux = this.slotsInRange(tpl.from, tpl.to);
          if (creneaux.length > 0) {
            payloads.push({ medecinId: this.medecinId, date: dateStr, creneaux });
          }
        }
      }
      cur.setDate(cur.getDate() + 1);
    }

    if (payloads.length === 0) { this.showToast('error', 'Aucun créneau à appliquer pour cette période'); return; }

    this.showToast('success', `⏳ Application sur ${payloads.length} jours…`);
    let done = 0, errors = 0;
    
    from(payloads).pipe(
      concatMap(p => this.http.post<any>(`${environment.apiUrl}/api/disponibilites`, p).pipe(
        catchError(err => {
          errors++;
          return of(null);
        })
      ))
    ).subscribe({
      next: (res) => {
        if (res !== null) done++;
      },
      complete: () => {
        this.onApplyComplete(done, errors);
      }
    });
  }

  private onApplyComplete(done: number, errors: number) {
    this.loadDisponibilites();
    if (errors === 0) this.showToast('success', `✅ Modèle appliqué sur ${done} jours !`);
    else this.showToast('error', `⚠️ ${done} jours OK, ${errors} erreurs`);
  }

  // ──────────────────────────────────────────────
  // CALENDAR
  // ──────────────────────────────────────────────

  loadDisponibilites() {
    if (!this.medecinId) { this.buildCalendar(); return; }
    this.http.get<any[]>(`${environment.apiUrl}/api/disponibilites/medecin/${this.medecinId}`)
      .subscribe({
        next: (data) => { this.disponibilites = data; this.buildCalendar(); this.cdr.detectChanges(); },
        error: () => this.buildCalendar()
      });
  }

  loadExceptions() {
    if (!this.medecinId) return;
    this.http.get<any[]>(`${environment.apiUrl}/api/doctor-requests/medecin/${this.medecinId}`).subscribe({
      next: (reqs) => {
        this.approvedExceptions = reqs.filter(r => r.type === 'DEROGATION_HORAIRE' && r.status === 'APPROUVE');
        this.buildCalendar();
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  buildCalendar() {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);

    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    this.calendarDays = [];
    for (let i = 0; i < startOffset; i++) this.calendarDays.push({ empty: true });

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const date = new Date(year, month, d);
      const dateStr = this.toDateString(date);
      const isPast = date < today;
      const dispo = this.disponibilites.find(dp => dp.date === dateStr);

      // Is this weekday active according to admin config?
      const jsDay = date.getDay();
      const tpl = this.weekTemplate.find(w => w.dayIndex === jsDay);
      let dayIsActive = tpl ? tpl.active : true;

      // Check if there is an approved exception to unlock this day
      const exception = this.approvedExceptions.find(e => e.details?.date === dateStr);
      if (exception) {
        dayIsActive = true;
      }

      this.calendarDays.push({
        day: d, dateStr, isPast, dayIsActive,
        isToday: this.toDateString(today) === dateStr,
        hasSlots: !!dispo && dispo.creneaux?.length > 0,
        creneaux: dispo?.creneaux || [],
        empty: false,
        exception: exception
      });
    }
    this.cdr.detectChanges();
  }

  toDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  prevMonth() { this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1); this.buildCalendar(); }
  nextMonth() { this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1); this.buildCalendar(); }

  get monthLabel(): string {
    const months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    return `${months[this.currentDate.getMonth()]} ${this.currentDate.getFullYear()}`;
  }

  openSlotModal(day: any) {
    if (day.isPast || day.empty || !day.dayIsActive) return;

    this.selectedDay = day;
    this.selectedSlots = [...day.creneaux];

    // If day was unlocked via exception, restrict slots to the approved hours
    if (day.exception) {
      this.allSlots = this.slotsInRange(day.exception.details.heureDebut, day.exception.details.heureFin);
    } else {
      const close = this.sysConfig.heureFermeture || '17:00';
      this.allSlots = [...this.timeOptions].filter(t => t < close);
    }

    this.showSlotModal = true;
  }

  toggleSlot(slot: string) {
    // Enforce maxRdvJour constraint
    const idx = this.selectedSlots.indexOf(slot);
    if (idx > -1) {
      this.selectedSlots.splice(idx, 1);
    } else {
      this.selectedSlots.push(slot);
    }
  }

  isSlotSelected(slot: string): boolean { return this.selectedSlots.includes(slot); }

  isSlotDisabled(slot: string): boolean {
    return false;
  }

  // ── Drag-select support ──
  private isDragging = false;
  private dragAction: 'add' | 'remove' = 'add'; // set on mousedown based on initial slot state

  onSlotMouseDown(slot: string, event: MouseEvent) {
    event.preventDefault(); // prevent text selection
    if (this.isSlotDisabled(slot)) return;
    this.isDragging = true;
    // determine action based on current state of the clicked slot
    this.dragAction = this.isSlotSelected(slot) ? 'remove' : 'add';
    this.applyDragAction(slot);
    this.cdr.detectChanges();
  }

  onSlotMouseEnter(slot: string) {
    if (!this.isDragging || this.isSlotDisabled(slot)) return;
    this.applyDragAction(slot);
    this.cdr.detectChanges();
  }

  onDragEnd() {
    this.isDragging = false;
  }

  private applyDragAction(slot: string) {
    const idx = this.selectedSlots.indexOf(slot);
    if (this.dragAction === 'add') {
      if (idx === -1) {
        this.selectedSlots.push(slot);
      }
    } else {
      if (idx > -1) this.selectedSlots.splice(idx, 1);
    }
  }

  saveSlots() {
    const payload = { medecinId: this.medecinId, date: this.selectedDay.dateStr, creneaux: this.selectedSlots };
    this.http.post<any>(`${environment.apiUrl}/api/disponibilites`, payload).subscribe({
      next: () => { this.showSlotModal = false; this.loadDisponibilites(); this.showToast('success', '✅ Disponibilités enregistrées !'); },
      error: () => this.showToast('error', "❌ Erreur lors de l'enregistrement")
    });
  }

  clearDay(day: any) {
    const dispo = this.disponibilites.find(d => d.date === day.dateStr);
    if (!dispo) return;
    this.http.delete(`${environment.apiUrl}/api/disponibilites/${dispo.id}`).subscribe({
      next: () => { this.loadDisponibilites(); this.showToast('success', '🗑️ Disponibilités supprimées'); }
    });
  }

  goToDemandes(type: string, dayKey: string, event: Event) {
    event.stopPropagation();
    event.preventDefault();
    this.navigateTo.emit({ section: 'mes-demandes', data: { type: type, dayKey: dayKey } });
  }

  showToast(type: string, message: string) {
    this.toast = { type, message };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 3500);
  }

  // Info banner: display sysConfig rules to the doctor
  get cancellationLabel(): string { return `${this.sysConfig.delaiAnnulation}h`; }
  get bookingDelayLabel(): string {
    if (this.sysConfig.delaiAvantPriseRdv === 0) return 'Immédiat';
    return `${this.sysConfig.delaiAvantPriseRdv}h`;
  }
  get slotDurationLabel(): string { return `${this.sysConfig.dureeCreneau} min`; }
  get maxPerPatientLabel(): string { return `${this.sysConfig.maxRdvActifsPatient} RDV actifs`; }
}