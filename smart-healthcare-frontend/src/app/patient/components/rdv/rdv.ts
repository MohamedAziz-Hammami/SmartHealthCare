import { Component, OnInit, OnChanges, OnDestroy, Input, ChangeDetectorRef, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { environment } from '../../../../environments/environment';
import { SystemConfigService } from '../../../shared/services/system-config.service';

@Component({
  selector: 'app-rdv',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rdv.html',
  styleUrl: './rdv.css'
})
export class RdvComponent implements OnInit, OnChanges, OnDestroy {
  private toRdvDateTime(dateStr: string | Date, heure?: string): Date {
    let d: Date;
    if (typeof dateStr === 'string') {
      if (dateStr.includes('-')) {
        const [y, m, day] = dateStr.split('T')[0].split('-').map(Number);
        d = new Date(y, m - 1, day);
      } else if (dateStr.includes('/')) {
        const [day, m, y] = dateStr.split('/').map(Number);
        d = new Date(y, m - 1, day);
      } else {
        d = new Date(dateStr);
      }
    } else {
      d = new Date(dateStr);
    }

    if (isNaN(d.getTime())) d = new Date();

    const [h, min] = (heure || '00:00').split(':').map(Number);
    if (!isNaN(h) && !isNaN(min)) {
      d.setHours(h, min, 0, 0);
    } else {
      d.setHours(0, 0, 0, 0);
    }
    return d;
  }

  private sortRdvsForDisplay(list: any[]): any[] {
    const now = new Date().getTime();
    return [...list].sort((a, b) => {
      const aDt = this.toRdvDateTime(a.date, a.heure).getTime();
      const bDt = this.toRdvDateTime(b.date, b.heure).getTime();
      const aFuture = aDt >= now;
      const bFuture = bDt >= now;

      if (aFuture && !bFuture) return -1;
      if (!aFuture && bFuture) return 1;
      if (aFuture && bFuture) return aDt - bDt;
      return bDt - aDt;
    });
  }

  isPastRdv(dateStr: string | Date): boolean {
    if (!dateStr) return false;
    const d = this.toRdvDateTime(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d < today;
  }

  isPastRdvDateTime(rdv: any): boolean {
    const dt = this.toRdvDateTime(rdv?.date, rdv?.heure);
    return dt.getTime() < Date.now();
  }

  get upcomingCount(): number {
    return this.rdvList.filter(r => !this.isPastRdvDateTime(r)).length;
  }

  get pastCount(): number {
    return this.rdvList.filter(r => this.isPastRdvDateTime(r)).length;
  }

  get upcomingConfirmedRdv(): any | null {
    return this.rdvList.find(r => !this.isPastRdvDateTime(r) && r.statut === 'CONFIRME') || null;
  }

  get upcomingPendingRdv(): any | null {
    return this.rdvList.find(r => !this.isPastRdvDateTime(r) && r.statut === 'EN_ATTENTE') || null;
  }

  get upcomingProposalRdv(): any | null {
    return this.rdvList.find(r => r.statut === 'REPORT_PROPOSE') || null;
  }

  get heroRdv(): any | null {
    return this.upcomingProposalRdv || this.upcomingConfirmedRdv || this.upcomingPendingRdv;
  }

  get displayRdvs(): any[] {
    const up = this.heroRdv;
    if (!up) return this.rdvList;
    return this.rdvList.filter(r => {
      if (up.id && r.id) return r.id !== up.id;
      return !(r.date === up.date && r.heure === up.heure && r.medecinNom === up.medecinNom);
    });
  }

  @Input() preselectedMedecin: any = null;
  @Input() preselectedDate: string | null = null;
  @Input() preselectedSlot: string | null = null;
  @Input() pendingAiData: any = null;
  @Input() pulseTimer: boolean = false;
  @Input() focusRdvId: string | null = null;

  hasAiDiagnosis = false;
  shareAiDiagnosis = false;
  storedDiagnosis: string = '';
  storedConfidence: number = 0;
  storedSymptoms: string[] = [];

  private pendingDeepLink: { date: string, slot: string | null } | null = null;

  rdvList: any[] = [];
  medecins: any[] = [];
  filteredMedecins: any[] = [];
  searchMedecin: string = '';
  showModal: boolean = false;
  selectedMedecin: any = null;
  selectedSlot: any = null;
  patientId: string = '';
  patientNom: string = '';
  isPreselected: boolean = false;
  motif: string = '';

  weekDays: any[] = [];
  weekOffset: number = 0;
  disponibilites: any[] = [];
  loadingSlots: boolean = false;
  private countdownInterval: any = null;
  countdownDaysDisplay: string = '00';
  countdownHoursDisplay: string = '00';
  countdownMinutesDisplay: string = '00';
  countdownSecondsDisplay: string = '00';
  heroFocusPulse: boolean = false;
  focusedRdvId: string | null = null;
  showCancelConfirm: boolean = false;
  cancelTargetRdv: any = null;
  cancellingRdv: boolean = false;
  showRdvSentNotice: boolean = false;
  sentDoctorName: string = '';
  private sentNoticeTimer: any = null;

  sysConfig: any = null;
  showRuleError: boolean = false;
  ruleErrorMessage: string = '';
  doctorRdvs: any[] = [];

  // ── DomSanitizer injected to allow SVG innerHTML ──
  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer,
    private configService: SystemConfigService
  ) { }

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.patientId = user.userId || user.id || user._id || '';
      this.patientNom = (user.nom || '').replace(/^Dr\.\s*/i, '');
    }
    this.configService.getConfig().subscribe(c => {
      this.sysConfig = c;
      if (this.selectedMedecin) this.buildWeek();
      this.cdr.detectChanges();
    });
    this.loadRdvs();
    this.loadMedecins();

    // Read AI diagnosis from the correct sessionStorage key used by diagnostic-ia
    try {
      const chatStateRaw = sessionStorage.getItem('diagnoSense.chatState.v1');
      if (chatStateRaw) {
        const chatState = JSON.parse(chatStateRaw);
        const result = chatState?.activeResult;
        if (result?.disease) {
          this.hasAiDiagnosis = true;
          this.shareAiDiagnosis = true;  // default ON — patient can opt-out
          this.storedDiagnosis = result.disease;
          this.storedConfidence = result.confidence || 0;
          this.storedSymptoms = result.symptoms_received || [];
        }
      }
    } catch { /* ignore parse errors */ }
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['preselectedMedecin'] && this.preselectedMedecin) {
      this.isPreselected = true;
      this.openModal();

      // Store pending deep link data
      if (this.preselectedDate) {
        this.pendingDeepLink = {
          date: this.preselectedDate,
          slot: this.preselectedSlot
        };
      }

      this.selectMedecin(this.preselectedMedecin);
    }

    // When coming via "Book with Doctor" from diagnosis page, pendingAiData carries the result.
    // Show the consent toggle so the patient can choose to share it.
    if (changes['pendingAiData'] && this.pendingAiData?.aiDiagnosis) {
      this.hasAiDiagnosis = true;
      this.shareAiDiagnosis = true;  // default ON — patient can opt-out
      this.storedDiagnosis = this.pendingAiData.aiDiagnosis;
      this.storedConfidence = this.pendingAiData.aiConfidence || 0;
      this.storedSymptoms = this.pendingAiData.symptomsReported || [];
    }

    if (changes['focusRdvId'] && this.focusRdvId) {
      this.focusSpecificRdv(this.focusRdvId);
    }
  }

  // Proposal State
  showProposalModal: boolean = false;
  selectedProposalRdv: any = null;
  showProposalResponseNotice: boolean = false;
  proposalResponseType: 'accepted' | 'refused' = 'accepted';
  proposalResponseDoctor: string = '';

  openProposalModal(rdv: any) {
    this.selectedProposalRdv = rdv;
    this.showProposalModal = true;
    this.cdr.detectChanges();
  }

  closeProposalModal() {
    this.showProposalModal = false;
    this.selectedProposalRdv = null;
    this.cdr.detectChanges();
  }

  accepterReport(id: string) {
    const doctorName = this.selectedProposalRdv?.medecinNom || '';
    this.http.put(`${environment.apiUrl}/api/rendezvous/${id}/accepter-report`, {})
      .subscribe({
        next: () => {
          this.closeProposalModal();
          this.proposalResponseType = 'accepted';
          this.proposalResponseDoctor = doctorName;
          this.showProposalResponseNotice = true;
          this.loadRdvs();
          this.cdr.detectChanges();
        }
      });
  }

  refuserReport(id: string) {
    const doctorName = this.selectedProposalRdv?.medecinNom || '';
    this.http.put(`${environment.apiUrl}/api/rendezvous/${id}/refuser-report`, {})
      .subscribe({
        next: () => {
          this.closeProposalModal();
          this.proposalResponseType = 'refused';
          this.proposalResponseDoctor = doctorName;
          this.showProposalResponseNotice = true;
          this.loadRdvs();
          this.cdr.detectChanges();
        }
      });
  }

  closeProposalResponseNotice() {
    this.showProposalResponseNotice = false;
    this.cdr.detectChanges();
  }

  ngOnDestroy() {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    if (this.sentNoticeTimer) clearTimeout(this.sentNoticeTimer);
  }

  get confirmedCount(): number { return this.rdvList.filter(r => r.statut === 'CONFIRME').length; }
  get pendingCount(): number { return this.rdvList.filter(r => r.statut === 'EN_ATTENTE').length; }

  loadRdvs() {
    if (!this.patientId) return;
    this.http.get<any[]>(`${environment.apiUrl}/api/rendezvous/patient/${this.patientId}`)
      .subscribe({
        next: (data) => {
          const cleaned = data.filter(r => r.statut !== 'ANNULE');
          this.rdvList = this.sortRdvsForDisplay(cleaned);
          this.startUpcomingCountdown();
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur RDV:', err)
      });
  }

  clearSelectedMedecin() {
    this.selectedMedecin = null;
    this.selectedSlot = null;
    this.weekDays = [];
    this.disponibilites = [];
    this.weekOffset = 0;
  }

  loadMedecins() {
    this.http.get<any[]>(`${environment.apiUrl}/api/medecins`)
      .subscribe({
        next: (data) => { this.medecins = data.filter(m => m.statut?.toUpperCase() === 'ACTIF'); this.filteredMedecins = this.medecins; this.cdr.detectChanges(); },
        error: (err) => console.error('Erreur médecins:', err)
      });
  }

  filterMedecinsSearch() {
    this.filteredMedecins = this.medecins.filter(m =>
      m.nom?.toLowerCase().includes(this.searchMedecin.toLowerCase()) ||
      m.specialite?.toLowerCase().includes(this.searchMedecin.toLowerCase())
    );
  }

  openModal() {
    this.showModal = true;
    this.selectedSlot = null;
    this.searchMedecin = '';
    this.filteredMedecins = this.medecins;
    this.disponibilites = [];
    this.weekOffset = 0;
    this.motif = '';
    if (!this.preselectedMedecin) {
      this.isPreselected = false;
      this.selectedMedecin = null;
    }
  }

  closeModal() {
    this.showModal = false;
    this.selectedMedecin = null;
    this.isPreselected = false;
    this.preselectedMedecin = null;
    this.selectedSlot = null;
    this.disponibilites = [];
    this.weekOffset = 0;
    this.motif = '';
  }

  selectMedecin(medecin: any) {
    this.selectedMedecin = medecin;
    this.selectedSlot = null;
    this.weekOffset = 0;
    this.loadDisponibilites();
    this.cdr.detectChanges();
  }

  loadDisponibilites() {
    if (!this.selectedMedecin) return;
    this.loadingSlots = true;
    const medecinId = this.selectedMedecin.id || this.selectedMedecin._id;

    // Fetch doctor's RDVs to cross-filter
    this.http.get<any[]>(`${environment.apiUrl}/api/rendezvous/medecin/${medecinId}`).subscribe({
      next: (rdvs) => {
        this.doctorRdvs = (rdvs || []).filter(r => r.statut !== 'ANNULE');

        this.http.get<any[]>(`${environment.apiUrl}/api/disponibilites/medecin/${medecinId}`)
          .subscribe({
            next: (data) => {
              this.disponibilites = data;
              this.loadingSlots = false;

              if (this.pendingDeepLink) {
                this.navigateToDate(this.pendingDeepLink.date);
                if (this.pendingDeepLink.slot) {
                  this.applyDeepLinkSlot(this.pendingDeepLink.date, this.pendingDeepLink.slot);
                }
                this.pendingDeepLink = null;
              } else {
                this.buildWeek();
              }
              this.cdr.detectChanges();
            },
            error: () => {
              this.loadingSlots = false;
              this.buildWeek();
              this.cdr.detectChanges();
            }
          });
      },
      error: () => {
        this.loadingSlots = false;
        this.cdr.detectChanges();
      }
    });
  }

  private applyDeepLinkSlot(dateStr: string, slotStr: string) {
    setTimeout(() => {
      const day = this.weekDays.find(d => d.dateStr === dateStr);
      if (day && day.slots.includes(slotStr)) {
        this.selectSlot(day, slotStr);
        this.cdr.detectChanges();
      }
    }, 100);
  }

  buildWeek() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(today);
    const dayOfWeek = today.getDay();
    const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    startOfWeek.setDate(today.getDate() + diff + (this.weekOffset * 7));

    this.weekDays = [];
    const dayNames = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

    for (let i = 0; i < 7; i++) {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + i);
      const dateStr = this.toDateStr(date);
      const isPast = date < today;
      const dispo = this.disponibilites.find(d => d.date === dateStr);
      const slots = dispo?.creneaux || [];

      const dayNameLower = dayNames[date.getDay()];
      const isActive = this.sysConfig?.joursActifs ? this.sysConfig.joursActifs[dayNameLower] : true;
      let filteredSlots = (!isActive || isPast) ? [] : this.filterSlotsByDuration(slots);

      // Filter slots by admin lead time AND existing appointments
      if (filteredSlots.length > 0) {
        const delayHours = this.sysConfig?.delaiAvantPriseRdv ?? 0;
        const now = new Date();
        const minTime = now.getTime() + (delayHours * 60 * 60 * 1000);

        filteredSlots = filteredSlots.filter(slot => {
          // 1. Check Lead Time
          const slotTimeStr = slot.includes(':') ? slot : `${slot}:00`;
          const slotDate = new Date(`${dateStr}T${slotTimeStr}:00`);
          if (slotDate.getTime() <= minTime) return false;

          // 2. Check if already booked
          const isTaken = this.doctorRdvs.some(r => {
            const rDate = r.date.split('T')[0];
            const dDate = dateStr.split('T')[0];
            return rDate === dDate && r.heure === slot;
          });

          return !isTaken;
        });
      }

      this.weekDays.push({
        date, dateStr,
        dayName: this.toDateStr(today) === dateStr ? 'Auj.' : this.getDayName(date),
        dayNum: date.getDate(),
        monthName: this.getMonthName(date),
        isPast,
        isToday: this.toDateStr(today) === dateStr,
        isActive,
        slots: filteredSlots,
        grouped: this.groupSlotsByPeriod(filteredSlots),
        hasSlots: isActive && !isPast && filteredSlots.length > 0
      });
    }
    this.cdr.detectChanges();
  }

  private groupSlotsByPeriod(slots: string[]) {
    const g = { matin: [] as string[], apresmidi: [] as string[], soir: [] as string[] };
    slots.forEach(s => {
      const h = parseInt(s.split(':')[0], 10);
      if (h >= 8 && h < 12) g.matin.push(s);
      else if (h >= 12 && h < 17) g.apresmidi.push(s);
      else if (h >= 17 && h < 20) g.soir.push(s);
    });
    return g;
  }

  prevWeek() { if (this.weekOffset <= 0) return; this.weekOffset--; this.buildWeek(); }
  nextWeek() { this.weekOffset++; this.buildWeek(); }

  get weekLabel(): string {
    if (this.weekDays.length === 0) return '';
    const first = this.weekDays[0];
    const last = this.weekDays[6];
    return `${first.dayNum} ${first.monthName} — ${last.dayNum} ${last.monthName} ${last.date.getFullYear()}`;
  }

  selectSlot(day: any, slot: string) {
    if (day.isPast) return;
    this.selectedSlot = { date: day.dateStr, heure: slot, dayLabel: `${day.dayName} ${day.dayNum} ${day.monthName}` };
    this.cdr.detectChanges();
  }

  isSlotSelected(day: any, slot: string): boolean {
    return this.selectedSlot?.date === day.dateStr && this.selectedSlot?.heure === slot;
  }

  toDateStr(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  getDayName(date: Date): string { return ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'][date.getDay()]; }
  getMonthName(date: Date): string { return ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'][date.getMonth()]; }

  getSlotEnd(startTime: string): string {
    if (!startTime || !this.sysConfig) return startTime;
    const duration = this.sysConfig.dureeCreneau || 30;
    const [h, m] = startTime.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return startTime;

    let totalMin = h * 60 + m + duration;
    const endH = Math.floor(totalMin / 60) % 24;
    const endM = totalMin % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  }

  filterSlotsByDuration(slots: string[]): string[] {
    if (!slots || slots.length === 0 || !this.sysConfig) return slots;
    const duration = this.sysConfig.dureeCreneau || 30;
    const sorted = [...slots].sort();
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const [startH, startM] = first.split(':').map(Number);
    const [endH, endM] = last.split(':').map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;
    const generated: string[] = [];
    let current = startTotal;
    while (current <= endTotal) {
      const h = Math.floor(current / 60);
      const m = current % 60;
      generated.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      current += duration;
    }
    return generated;
  }

  get totalSlotsThisWeek(): number { return this.weekDays.reduce((sum, d) => sum + d.slots.length, 0); }

  confirmerRdv() {
    if (!this.selectedMedecin) { alert('Veuillez sélectionner un médecin!'); return; }
    if (!this.selectedSlot) { alert('Veuillez sélectionner un créneau!'); return; }

    const medecinId = this.selectedMedecin.id || this.selectedMedecin._id;
    const doctorName = (this.selectedMedecin.nom || '').replace(/^Dr\.\s*/i, '').trim();
    const rdvData: any = {
      medecinId,
      medecinNom: doctorName,
      specialite: this.selectedMedecin.specialite || '',
      lieu: this.selectedMedecin.adresseCabinet || 'Cabinet médical',
      date: this.selectedSlot.date,
      heure: this.selectedSlot.heure,
      motif: this.motif,
      patientId: this.patientId,
      patientNom: this.patientNom,
      statut: 'EN_ATTENTE',
      // Only include AI data when the patient explicitly consents (toggle ON)
      shareAiDiagnosis: this.shareAiDiagnosis,
      aiDiagnosis: this.shareAiDiagnosis ? this.storedDiagnosis : null,
      aiConfidence: this.shareAiDiagnosis ? this.storedConfidence : null,
      symptomsReported: this.shareAiDiagnosis ? this.storedSymptoms : []
    };

    // Debug log to verify AI fields before sending
    console.log('[RDV] confirmerRdv — shareAiDiagnosis:', this.shareAiDiagnosis, '| aiDiagnosis:', this.storedDiagnosis);

    this.http.post(`${environment.apiUrl}/api/rendezvous`, rdvData, { responseType: 'text' }).subscribe({
      next: () => {
        this.http.put(
          `${environment.apiUrl}/api/disponibilites/medecin/${medecinId}/date/${this.selectedSlot.date}/remove-creneau`,
          this.selectedSlot.heure
        ).subscribe();
        this.showSentNotice(doctorName);
        this.closeModal();
        this.loadRdvs();
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (err.status === 400 && err.error) {
          this.showRuleErrorPopup(err.error);
        } else {
          console.error('Erreur création RDV:', err);
        }
      }
    });
  }

  dismissSentNotice() {
    this.showRdvSentNotice = false;
    if (this.sentNoticeTimer) {
      clearTimeout(this.sentNoticeTimer);
      this.sentNoticeTimer = null;
    }
    this.cdr.detectChanges();
  }

  private showSentNotice(doctorName: string) {
    this.sentDoctorName = doctorName || '';
    this.showRdvSentNotice = true;
    if (this.sentNoticeTimer) clearTimeout(this.sentNoticeTimer);
    this.sentNoticeTimer = setTimeout(() => {
      this.showRdvSentNotice = false;
      this.cdr.detectChanges();
      this.sentNoticeTimer = null;
    }, 3200);
  }

  annulerRdv(id: string) {
    this.http.put(`${environment.apiUrl}/api/rendezvous/${id}/annuler`, {}).subscribe({
      next: () => { this.loadRdvs(); this.cdr.detectChanges(); },
      error: (err) => console.error('Erreur annulation:', err)
    });
  }

  openCancelConfirm(rdv: any, event?: Event) {
    if (event) event.stopPropagation();

    // Validate cancellation delay
    if (this.sysConfig && this.sysConfig.delaiAnnulation) {
      const targetTime = this.toRdvDateTime(rdv.date, rdv.heure).getTime();
      const diffHours = (targetTime - Date.now()) / (1000 * 60 * 60);
      if (diffHours < this.sysConfig.delaiAnnulation) {
        this.showRuleErrorPopup(`Vous ne pouvez plus annuler ce rendez-vous. Le délai d'annulation minimum est de ${this.sysConfig.delaiAnnulation} heures.`);
        return;
      }
    }

    this.cancelTargetRdv = rdv;
    this.showCancelConfirm = true;
  }

  closeCancelConfirm() {
    if (this.cancellingRdv) return;
    this.showCancelConfirm = false;
    this.cancelTargetRdv = null;
  }

  showRuleErrorPopup(message: string) {
    this.ruleErrorMessage = message;
    this.showRuleError = true;
    this.cdr.detectChanges();
  }

  closeRuleError() {
    this.showRuleError = false;
    this.ruleErrorMessage = '';
  }

  confirmCancelRendezVous() {
    if (!this.cancelTargetRdv?.id || this.cancellingRdv) return;
    this.cancellingRdv = true;
    this.http.put(`${environment.apiUrl}/api/rendezvous/${this.cancelTargetRdv.id}/annuler`, {}).subscribe({
      next: () => {
        this.cancellingRdv = false;
        this.closeCancelConfirm();
        this.loadRdvs();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cancellingRdv = false;
        console.error('Erreur annulation:', err);
      }
    });
  }

  isFocusedRdv(rdv: any): boolean {
    if (!this.focusedRdvId || rdv?.id == null) return false;
    return String(rdv.id) === this.focusedRdvId;
  }

  getStatusClass(statut: string): string {
    switch (statut) {
      case 'CONFIRME': return 'status-confirmed';
      case 'EN_ATTENTE': return 'status-pending';
      case 'ANNULE': return 'status-annule';
      default: return '';
    }
  }

  getStatusLabel(statut: string): string {
    switch (statut) {
      case 'CONFIRME': return '✅ Confirmé';
      case 'EN_ATTENTE': return '⏳ En attente';
      case 'ANNULE': return '❌ Annulé';
      default: return statut;
    }
  }

  formatDate(date: string): { day: string, month: string } {
    const months = ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'];
    const d = new Date(date);
    return { day: d.getDate().toString(), month: months[d.getMonth()] };
  }

  formatDateLong(date: string | Date): string {
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  getRdvEta(rdv: any): string {
    const target = this.toRdvDateTime(rdv?.date, rdv?.heure).getTime();
    const diff = target - Date.now();
    if (diff <= 0) return 'Passé';

    const totalMin = Math.floor(diff / 60000);
    const days = Math.floor(totalMin / (24 * 60));
    const hours = Math.floor((totalMin % (24 * 60)) / 60);

    if (days > 0) return `Dans ${days}j ${hours}h`;
    if (hours > 0) return `Dans ${hours}h`;
    return 'Dans moins d\'1h';
  }

  isUpcomingConfirmed(rdv: any): boolean {
    return !!rdv && rdv.statut === 'CONFIRME' && !this.isPastRdvDateTime(rdv);
  }

  getCountdownPart(rdv: any, part: 'd' | 'h' | 'm' | 's'): string {
    if (!this.isUpcomingConfirmed(rdv)) return '00';
    const target = this.toRdvDateTime(rdv?.date, rdv?.heure).getTime();
    const diff = Math.max(0, target - Date.now());
    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    if (part === 'd') return String(days).padStart(2, '0');
    if (part === 'h') return String(hours).padStart(2, '0');
    if (part === 'm') return String(mins).padStart(2, '0');
    return String(secs).padStart(2, '0');
  }

  getCountdownState(rdv: any): 'far' | 'close' | 'imminent' {
    if (!this.isUpcomingConfirmed(rdv)) return 'far';
    const target = this.toRdvDateTime(rdv?.date, rdv?.heure).getTime();
    const diff = Math.max(0, target - Date.now());
    const daysLeft = diff / 86400000;

    if (daysLeft <= 1) return 'imminent';
    if (daysLeft <= 14) return 'close';
    return 'far';
  }

  getCountdownCaption(rdv: any): string {
    const state = this.getCountdownState(rdv);
    if (state === 'imminent') return 'Rendez-vous imminent';
    if (state === 'close') return 'Rendez-vous proche';
    return 'Rendez-vous planifie a l\'avance';
  }

  private startUpcomingCountdown() {
    if (this.countdownInterval) clearInterval(this.countdownInterval);

    const up = this.upcomingConfirmedRdv;
    if (!up) {
      this.countdownDaysDisplay = '00';
      this.countdownHoursDisplay = '00';
      this.countdownMinutesDisplay = '00';
      this.countdownSecondsDisplay = '00';
      return;
    }

    const target = this.toRdvDateTime(up.date, up.heure);
    const tick = () => {
      const diff = target.getTime() - Date.now();
      if (diff <= 0) {
        this.countdownDaysDisplay = '00';
        this.countdownHoursDisplay = '00';
        this.countdownMinutesDisplay = '00';
        this.countdownSecondsDisplay = '00';
        if (this.countdownInterval) clearInterval(this.countdownInterval);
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
      this.cdr.detectChanges();
    };

    tick();
    this.countdownInterval = setInterval(tick, 1000);
  }

  private focusSpecificRdv(rdvId: string) {
    const targetId = String(rdvId);
    this.focusedRdvId = targetId;

    const hero = this.heroRdv;
    if (hero?.id != null && String(hero.id) === targetId) {
      this.heroFocusPulse = true;
      setTimeout(() => { this.heroFocusPulse = false; this.cdr.detectChanges(); }, 3800);
    } else {
      this.heroFocusPulse = false;
    }

    setTimeout(() => {
      this.focusedRdvId = null;
      this.cdr.detectChanges();
    }, 3800);

    this.cdr.detectChanges();
  }

  // ── Specialty gradient ──
  getSpecGradient(specialite: string): string {
    if (!specialite) return 'linear-gradient(135deg, #667eea, #764ba2)';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return 'linear-gradient(135deg, #ff6b6b, #c0392b)';
    if (s.includes('dent')) return 'linear-gradient(135deg, #4facfe, #00c6fb)';
    if (s.includes('derm')) return 'linear-gradient(135deg, #f48fb1, #c2185b)';
    if (s.includes('péd') || s.includes('ped')) return 'linear-gradient(135deg, #ffca28, #ff8f00)';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'linear-gradient(135deg, #43e97b, #0ba360)';
    if (s.includes('gynéc') || s.includes('gynec')) return 'linear-gradient(135deg, #f06292, #ad1457)';
    if (s.includes('neuro')) return 'linear-gradient(135deg, #7c4dff, #311b92)';
    if (s.includes('ophtalm')) return 'linear-gradient(135deg, #ce93d8, #7b1fa2)';
    if (s.includes('orthop')) return 'linear-gradient(135deg, #26c6da, #00695c)';
    if (s.includes('psychi')) return 'linear-gradient(135deg, #90a4ae, #455a64)';
    if (s.includes('urol')) return 'linear-gradient(135deg, #42a5f5, #0d47a1)';
    if (s.includes('endocrin')) return 'linear-gradient(135deg, #ffca28, #e65100)';
    if (s.includes('rhumato')) return 'linear-gradient(135deg, #7986cb, #283593)';
    if (s.includes('gastro')) return 'linear-gradient(135deg, #ff8a65, #bf360c)';
    if (s.includes('pneumo')) return 'linear-gradient(135deg, #80deea, #006064)';
    if (s.includes('oncol')) return 'linear-gradient(135deg, #e91e63, #880e4f)';
    if (s.includes('radio')) return 'linear-gradient(135deg, #b0bec5, #263238)';
    if (s.includes('anest')) return 'linear-gradient(135deg, #5c6bc0, #1a237e)';
    if (s.includes('chirur')) return 'linear-gradient(135deg, #78909c, #263238)';
    if (s.includes('allergo')) return 'linear-gradient(135deg, #aed581, #33691e)';
    if (s.includes('infectio')) return 'linear-gradient(135deg, #66bb6a, #1b5e20)';
    if (s.includes('néphro') || s.includes('nephro')) return 'linear-gradient(135deg, #ff7043, #bf360c)';
    if (s.includes('hémato') || s.includes('hemato')) return 'linear-gradient(135deg, #ef5350, #7f0000)';
    return 'linear-gradient(135deg, #667eea, #764ba2)';
  }

  // ── Specialty SVG icon — returns SafeHtml to bypass Angular sanitizer ──
  getSpecIcon(specialite: string): SafeHtml {
    const svg = this._getRawSvg(specialite);
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  private _getRawSvg(specialite: string): string {
    if (!specialite) return this._svgDefault();
    const s = specialite.toLowerCase();

    /* ── existing specialties (24x24 viewBox) ─────────────────────── */

    if (s.includes('cardio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

    if (s.includes('dent'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>`;

    if (s.includes('derm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;

    if (s.includes('péd') || s.includes('ped'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/><circle cx="10" cy="12" r="0.8" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="0.8" fill="currentColor" stroke="none"/><path d="M10 15.5c.5.8 1 1.2 2 1.2s1.5-.4 2-1.2"/></svg>`;

    if (s.includes('général') || s.includes('general') || s.includes('interne'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;

    if (s.includes('gynéc') || s.includes('gynec'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>`;

    if (s.includes('neuro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;

    if (s.includes('ophtalm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

    if (s.includes('orthop'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">🦴</span>`;

    if (s.includes('psychi'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">💭</span>`;

    /* ── 6 new specialties ──────────────────────────────────────────── */

    // ORL
    if (s.includes('orl'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73" fill="none"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79" fill="none"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/><path d="M36 50 C33 53 33 62 36 66 C38 68 44 68 44 65" fill="none"/><path d="M47 86 C45 90 46 97 50 97 C54 97 56 91 54 86" fill="none"/></svg>`;

    // Urologie
    if (s.includes('urol'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M28 43 C32 46 32 55 28 58" stroke-width="2.8"/><path d="M30 50 Q38 50 40 62 L40 78"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M72 43 C68 46 68 55 72 58" stroke-width="2.8"/><path d="M70 50 Q62 50 60 62 L60 78"/><path d="M40 78 C40 90 44 96 50 96 C56 96 60 90 60 78" fill="currentColor" fill-opacity="0.18"/></svg>`;

    // Endocrinologie
    if (s.includes('endocrin'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42" fill="none"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72" fill="none"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72" fill="none"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;

    // Rhumatologie
    if (s.includes('rhumato'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3" stroke-linecap="round"/><path d="M70 11 L80 11" stroke-width="3" stroke-linecap="round"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3" stroke-linecap="round"/><path d="M72 27 L82 27" stroke-width="3" stroke-linecap="round"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3" stroke-linecap="round"/><path d="M74 43 L84 43" stroke-width="3" stroke-linecap="round"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5" stroke-linecap="round"/><path d="M75 59.5 L87 59.5" stroke-width="3.5" stroke-linecap="round"/><line x1="12" y1="54" x2="7" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="12" y1="65" x2="7" y2="70" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="54" x2="93" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="65" x2="93" y2="70" stroke-width="2.2" stroke-linecap="round"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M27 76 L17 76" stroke-width="3" stroke-linecap="round"/><path d="M73 76 L83 76" stroke-width="3" stroke-linecap="round"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/><line x1="33" y1="17" x2="67" y2="17" stroke-width="1.2" opacity="0.4"/><line x1="31" y1="33" x2="69" y2="33" stroke-width="1.2" opacity="0.4"/><line x1="29" y1="49" x2="71" y2="49" stroke-width="1.2" opacity="0.4"/><line x1="28" y1="66" x2="72" y2="66" stroke-width="1.2" opacity="0.4"/><line x1="30" y1="82" x2="70" y2="82" stroke-width="1.2" opacity="0.4"/></svg>`;

    // Gastro
    if (s.includes('gastro'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/><path d="M23 50 C31 47 39 49 42 56" stroke-width="2.2" opacity="0.8"/><path d="M23 64 C31 61 39 63 42 70" stroke-width="2.2" opacity="0.8"/></svg>`;

    // Pneumologie
    if (s.includes('pneumo'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 8 L50 30"/><path d="M50 30 C50 30 42 32 36 38"/><path d="M50 30 C50 30 58 32 64 38"/><path d="M36 38 C28 42 20 50 18 60 C16 70 20 80 26 86 C30 90 35 91 39 89 C43 87 46 82 46 76 L46 42 C42 40 39 38 36 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M21 66 C30 62 40 66 44 78" stroke-width="2.2" opacity="0.7"/><path d="M64 38 C72 42 80 50 82 60 C84 70 80 80 74 86 C70 90 65 91 61 89 C57 87 54 82 54 76 L54 42 C58 40 61 38 64 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M79 66 C70 62 60 66 56 78" stroke-width="2.2" opacity="0.7"/><path d="M78 52 C70 50 60 51 56 58" stroke-width="1.8" opacity="0.5"/></svg>`;

    /* ── other specialties ──────────────────────────────────────────── */

    if (s.includes('oncol'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>`;

    if (s.includes('radio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h6M3 15h6M13 7h5M13 12h5M13 17h5"/></svg>`;

    if (s.includes('anest'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2h4v6l3 3-3 3v6h-4v-6l-3-3 3-3V2z"/></svg>`;

    if (s.includes('chirur'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/></svg>`;

    if (s.includes('allergo'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`;

    if (s.includes('infectio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>`;

    if (s.includes('néphro') || s.includes('nephro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 5 6 9c0 5 4 9 6 13 2-4 6-8 6-13 0-4-3-7-6-7z"/></svg>`;

    if (s.includes('hémato') || s.includes('hemato'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>`;

    return this._svgDefault();
  }

  private _svgDefault(): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
  }

  // ── Specialty CSS class ──
  getSpecClass(specialite: string): string {
    if (!specialite) return 'spec-default';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return 'spec-cardio';
    if (s.includes('dent')) return 'spec-dentiste';
    if (s.includes('derm')) return 'spec-dermato';
    if (s.includes('péd') || s.includes('ped')) return 'spec-pediatre';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'spec-generaliste';
    if (s.includes('gynéc') || s.includes('gynec')) return 'spec-gyneco';
    if (s.includes('neuro')) return 'spec-neuro';
    if (s.includes('ophtalm')) return 'spec-ophtalmo';
    if (s.includes('orthop')) return 'spec-ortho';
    if (s.includes('psychi')) return 'spec-psy';
    if (s.includes('urol')) return 'spec-uro';
    if (s.includes('endocrin')) return 'spec-endocrino';
    if (s.includes('rhumato')) return 'spec-rhumato';
    if (s.includes('gastro')) return 'spec-gastro';
    if (s.includes('pneumo')) return 'spec-pneumo';
    if (s.includes('oncol')) return 'spec-onco';
    if (s.includes('radio')) return 'spec-radio';
    if (s.includes('anest')) return 'spec-anesth';
    if (s.includes('chirur')) return 'spec-chirurgie';
    if (s.includes('allergo')) return 'spec-allergo';
    if (s.includes('infectio')) return 'spec-infectio';
    if (s.includes('néphro') || s.includes('nephro')) return 'spec-nephro';
    if (s.includes('hémato') || s.includes('hemato')) return 'spec-hemato';
    return 'spec-default';
  }

  // ── Legacy ──
  getAvatarGradient(nom: string): string {
    const gradients = [
      'linear-gradient(135deg, #667eea, #764ba2)',
      'linear-gradient(135deg, #f093fb, #f5576c)',
      'linear-gradient(135deg, #4facfe, #00f2fe)',
      'linear-gradient(135deg, #43e97b, #38f9d7)',
      'linear-gradient(135deg, #fa709a, #fee140)',
      'linear-gradient(135deg, #a18cd1, #fbc2eb)',
    ];
    const index = (nom?.charCodeAt(0) || 0) % gradients.length;
    return gradients[index];
  }

  private navigateToDate(dateStr: string) {
    if (!dateStr) return;
    const [y, m, d] = dateStr.split('-').map(Number);
    const target = new Date(y, m - 1, d);
    target.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dayOfWeek = today.getDay();
    const startOfCurrentWeekDiff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const startOfCurrentWeek = new Date(today);
    startOfCurrentWeek.setDate(today.getDate() + startOfCurrentWeekDiff);
    startOfCurrentWeek.setHours(0, 0, 0, 0);

    const diffMs = target.getTime() - startOfCurrentWeek.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24) + 0.1);
    this.weekOffset = Math.floor(diffDays / 7);

    this.buildWeek();
  }
}
