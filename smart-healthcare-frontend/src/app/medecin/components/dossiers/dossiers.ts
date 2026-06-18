import { Component, OnInit, Output, EventEmitter, ChangeDetectorRef, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-dossiers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dossiers.html',
  styleUrl: './dossiers.css'
})
export class DossiersComponent implements OnInit, OnChanges {

  // Emit to parent dashboard to switch section
  @Output() navigateTo = new EventEmitter<{ section: string; data?: any }>();   
  @Output() aiAutoOpenHandled = new EventEmitter<void>();
  
  // Specific patient passed in from dashboard navigation rules
  @Input() patientFilter: any = null;
  @Input() aiData: any = null;

  // Layout state: 'browse' = full page | 'detail' = split panel
  mode: 'browse' | 'detail' = 'browse';
  activeTab: 'confirmed' | 'annules' = 'confirmed';

  medecinId:  string = '';
  medecinNom: string = '';

  patients:        any[] = [];
  selectedPatient: any   = null;
  searchTerm:      string = '';
  sortMode: 'recent' | 'active' | 'oldest' | 'newest' = 'recent';

  // undefined = loading | null = not found | object = data
  patientDossier:       any   = null;
  patientPrescriptions: any[] = [];
  selectedPatientUser:  any   = null;

  // Prescription modal
  showPrescriptionModal:      boolean = false;
  selectedRdvForPrescription: any     = null;
  prescriptionSuccess:        boolean = false;
  prescriptionLoading:        boolean = false;
  
  // AI Suggestion states inside modal
  showSuggestionInModal: boolean = false;
  showDraftDetailModal:  boolean = false;
  modalDraft:            any     = null;
  rdvDraftsMap: Record<string, any[]> = {};

  // Absence modal
  showAbsenceModal:  boolean = false;
  showAbsenceSuccess: boolean = false;
  absenceModalRdv:   any     = null;
  absenceModalData:  { currentStrikes: number, historyCount: number, maxStrikes: number, banMonths: number } | null = null;
  absenceSuccessInfo: { patientName: string, absences: number, isBanned: boolean, banMonths: number } | null = null;

  prescriptionForm = {
    medicaments:       [{ nom: '', dose: '' }],
    frequence:         1,
    moments:           [] as string[],
    avecRepas:         'après',
    dureePreset:       '7j',
    dureeCustomNombre: 7,
    dureeCustomUnite:  'jours',
    notes:             ''
  };

  dureePresets = [
    { label: '3 jours',  value: '3j'     },
    { label: '5 jours',  value: '5j'     },
    { label: '7 jours',  value: '7j'     },
    { label: '10 jours', value: '10j'    },
    { label: '14 jours', value: '14j'    },
    { label: '1 mois',   value: '1m'     },
    { label: 'Autre',    value: 'custom' }
  ];

  momentsList  = ['Matin', 'Midi', 'Soir', 'Nuit'];

  repasOptions = [
    { label: 'Avant les repas',   value: 'avant'   },
    { label: 'Pendant les repas', value: 'pendant' },
    { label: 'Après les repas',   value: 'après'   },
    { label: 'À jeun',            value: 'jeun'    },
    { label: 'Sans contrainte',   value: 'libre'   }
  ];

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  // ════════════════════════════════════════════
  // LIFECYCLE
  // ════════════════════════════════════════════

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user      = JSON.parse(userStr);
      this.medecinId  = user.userId || user.id || user._id || '';
      this.medecinNom = (user.nom || '').replace(/^Dr\.\s*/i, '').trim();
    }
    this.loadPatients();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['patientFilter'] && changes['patientFilter'].currentValue && this.patients.length > 0) {
       this.autoSelectFilterPatient();
    }
    if (changes['aiData'] && changes['aiData'].currentValue && this.patientDossier) {
       this.applyAiPrescriptionSuggestion();
    }
  }

  private autoSelectFilterPatient() {
       if(!this.patientFilter || !this.patients) return;
       // find patient by name or ID
       const target = this.patients.find(p => 
          p.patientId === this.patientFilter.patientId || 
          p.patientNom === this.patientFilter.patientNom
       );
       if(target) {
          this.openPatient(target);
          if (this.aiData && this.aiData.autoOpenPrescription) {
            this.applyAiPrescriptionSuggestion();
          }
       }
  }

  private applyAiPrescriptionSuggestion() {
    if (!this.aiData) return;
    if (!this.selectedPatient) {
      setTimeout(() => this.applyAiPrescriptionSuggestion(), 60);
      return;
    }
    const sugg = this.aiData.aiSuggestion;
    const rdvs = this.patientDossier?.rendezVous || this.selectedPatient?.rdvs || [];

    // Try to find the exact RDV
    let rdvToOpen = null;
    if (this.aiData.rdvId) {
      rdvToOpen = rdvs.find((r: any) => (r.id || r._id) === this.aiData.rdvId);
    }

    // If not found by ID, find by Date
    if (!rdvToOpen && this.aiData.rdvDate) {
      rdvToOpen = rdvs.find((r: any) => r.date === this.aiData.rdvDate);
    }

    // If still not found, pick best available RDV
    if (!rdvToOpen) {
      const upcoming = this.getUpcomingConfirmedRdvs(rdvs);
      const confirmed = this.getConfirmedRdvs(rdvs);
      rdvToOpen = upcoming[0] || confirmed[0] || rdvs[0] || {};
    }

    this.openPrescriptionModal(rdvToOpen);

    this.aiAutoOpenHandled.emit();

    // Format suggestion data into the form (optional)
    if (sugg?.medications?.length) {
      this.prescriptionForm.medicaments = sugg.medications.map((m: any) => ({
        nom: m.name,
        dose: m.dose || ''
      }));
    }

    if (sugg?.precautions?.length) {
      this.prescriptionForm.notes = "Recommandations IA :\n- " + sugg.precautions.join("\n- ");
    }

    // clear so it doesn't trigger again
    this.aiData = null;
  }

  loadPatients() {
    if (!this.medecinId) return;
    this.http.get<any[]>(`http://localhost:8080/api/rendezvous/medecin/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          const seen = new Set<string>();
          this.patients = data
            .filter(r => { if (seen.has(r.patientId)) return false; seen.add(r.patientId); return true; })
            .map(r => ({
              patientId:  r.patientId,
              patientNom: r.patientNom,
              rdvs:       data.filter((rdv: any) => rdv.patientId === r.patientId)
            }));
          if (this.patientFilter) { 
            this.autoSelectFilterPatient(); 
          }
          this.cdr.detectChanges();

          // ── Background name refresh: update each patient's name from users endpoint ──
          this.patients.forEach((p: any) => {
            this.http.get<any>(`http://localhost:8080/api/users/${p.patientId}`).subscribe({
              next: (user) => {
                if (user?.nom && user.nom !== p.patientNom) {
                  const idx = this.patients.findIndex((x: any) => x.patientId === p.patientId);
                  if (idx !== -1) {
                    this.patients[idx] = { ...this.patients[idx], patientNom: user.nom };
                    this.patients = [...this.patients];
                    this.cdr.detectChanges();
                  }
                }
              },
              error: () => {}
            });
          });
        },
        error: (err) => console.error('Erreur patients:', err)
      });
  }

  loadPatientDossier(patientId: string) {
    this.patientDossier = undefined;
    this.cdr.detectChanges();
    this.http.get<any>(`http://localhost:8080/api/dossier-medical/patient/${patientId}`)
      .subscribe({
        next:  (data) => {
          this.patientDossier = data;
          // Use appointments from the selected patient object instead of the dossier, 
          // as the backend DossierMedical doesn't always include the full RDV list.
          const rdvsToLoad = data?.rendezVous || this.selectedPatient?.rdvs || [];
          this.loadDraftSuggestions(rdvsToLoad);
          this.cdr.detectChanges();
        },
        error: ()     => { 
          this.patientDossier = null; 
          // Fallback to selectedPatient rdvs if dossier load fails
          this.loadDraftSuggestions(this.selectedPatient?.rdvs || []);
          this.cdr.detectChanges(); 
        }
      });
  }

  private loadDraftSuggestions(rdvs: any[]) {
    this.rdvDraftsMap = {};
    // Ensure we handle both 'id' and '_id' for robustness across different API versions
    const targets = (rdvs || []).filter(r => r?.id || r?._id);
    targets.forEach(rdv => {
      const rid = rdv.id || rdv._id;
      this.http.get<any[]>(`http://localhost:8080/api/prescriptions/rdv/${rid}?type=draft_suggestion`)
        .subscribe({
          next: (data) => { this.rdvDraftsMap[rid] = data || []; this.cdr.detectChanges(); },
          error: () => { this.rdvDraftsMap[rid] = []; this.cdr.detectChanges(); }
        });
    });
  }

  getDraftsForRdv(rdv: any): any[] {
    const rid = rdv?.id || rdv?._id;
    if (!rid) return [];
    return this.rdvDraftsMap[rid] || [];
  }

  loadPatientPrescriptions(patientId: string) {
    this.http.get<any[]>(`http://localhost:8080/api/prescriptions/patient/${patientId}`)
      .subscribe({
        next: (data) => {
          this.patientPrescriptions = data
            .filter(p => p.medecinId === this.medecinId)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          this.cdr.detectChanges();
        },
        error: () => { this.patientPrescriptions = []; this.cdr.detectChanges(); }
      });
  }

  loadPatientUser(patientId: string) {
    this.selectedPatientUser = null;
    this.http.get<any>(`http://localhost:8080/api/users/${patientId}`).subscribe({
      next: (data) => {
        this.selectedPatientUser = data;

        // ── Propagate the freshest name everywhere it appears ──
        if (data?.nom) {
          // 1. Update detail panel name
          if (this.selectedPatient && this.selectedPatient.patientId === patientId) {
            this.selectedPatient = { ...this.selectedPatient, patientNom: data.nom };
          }

          // 2. Update the global patients list (affects compact list + browse rows)
          const idx = this.patients.findIndex((p: any) => p.patientId === patientId);
          if (idx !== -1) {
            this.patients[idx] = { ...this.patients[idx], patientNom: data.nom };
            // Force a new array reference so Angular detects the change
            this.patients = [...this.patients];
          }
        }

        this.cdr.detectChanges();
      },
      error: () => { this.selectedPatientUser = null; this.cdr.detectChanges(); }
    });
  }

  // ════════════════════════════════════════════
  // MODE TRANSITIONS
  // ════════════════════════════════════════════

  /**
   * Called when clicking a big browse card.
   * Transitions to detail mode and loads the first patient.
   */
  openPatient(p: any) {
    this.mode = 'detail';
    this.activeTab = 'confirmed';
    this.selectedPatient      = null;
    this.patientDossier       = undefined;
    this.patientPrescriptions = [];
    this.cdr.detectChanges();

    // Small delay to let the layout transition render first,
    // then mount the detail panel so its animation fires
    setTimeout(() => {
      this.selectedPatient = p;
      this.cdr.detectChanges();
      this.loadPatientDossier(p.patientId);
      this.loadPatientPrescriptions(p.patientId);
      this.loadPatientUser(p.patientId);
    }, 30);
  }

  /**
   * Called when clicking a compact list item in detail mode.
   * Stays in detail mode but swaps the patient with re-animation.
   */
  selectPatient(p: any) {
    if (this.selectedPatient?.patientId === p.patientId) return; // already selected
    this.activeTab = 'confirmed';
    this.selectedPatient      = null;
    this.patientDossier       = undefined;
    this.patientPrescriptions = [];
    this.cdr.detectChanges();

    setTimeout(() => {
      this.selectedPatient = p;
      this.cdr.detectChanges();
      this.loadPatientDossier(p.patientId);
      this.loadPatientPrescriptions(p.patientId);
      this.loadPatientUser(p.patientId);
    }, 30);
  }

  /**
   * Back button — returns to browse mode.
   */
  goBack() {
    this.selectedPatient      = null;
    this.patientDossier       = null;
    this.patientPrescriptions = [];
    this.mode = 'browse';
    this.cdr.detectChanges();
  }

  signalerAbsence(rdv: any) { this.openAbsenceModal(rdv); }

  openAbsenceModal(rdv: any) {
    if (!rdv || !rdv.id) return;
    this.absenceModalRdv = rdv;
    this.http.get<any>(`http://localhost:8080/api/users/${rdv.patientId || this.selectedPatient?.patientId}`).subscribe({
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
    this.showAbsenceModal = false;
    this.absenceModalRdv = null;
    this.absenceModalData = null;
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

        this.loadPatients();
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

  isPast(dateStr: string, timeStr?: string): boolean {
    if (!dateStr) return false;
    const now = new Date();
    if (!timeStr) {
      // Date-only comparison for legacy/general calls
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      return dateStr < todayStr;
    }
    // Full timestamp comparison
    const rdvDate = new Date(`${dateStr}T${timeStr}`);
    return rdvDate < now;
  }

  // ════════════════════════════════════════════
  // NAVIGATION TO PRESCRIPTIONS
  // Uses EventEmitter to tell dashboard to switch section
  // ════════════════════════════════════════════

  goToPrescriptions(patient: any, prescriptionId: string | null = null) {
    this.navigateTo.emit({
      section: 'prescriptions',
      data: {
        patientId:      patient.patientId,
        patientNom:     patient.patientNom,
        prescriptionId: prescriptionId
      }
    });
  }

  hasPrescription(rdv: any): boolean {
    const rid = rdv?.id || rdv?._id;
    if (!rid || !this.patientPrescriptions) return false;
    return this.patientPrescriptions.some(p => p.rdvId === rid);
  }

  goToExistingPrescription(rdv: any) {
    const rid = rdv?.id || rdv?._id;
    const existing = this.patientPrescriptions.find(p => p.rdvId === rid);
    this.goToPrescriptions(this.selectedPatient, existing?.id || existing?._id || null);
  }

  // ════════════════════════════════════════════
  // SEARCH
  // ════════════════════════════════════════════

  filteredPatients(): any[] {
    let list = [...this.patients];
    
    // 1. Search filter
    if (this.searchTerm.trim()) {
      const q = this.searchTerm.toLowerCase().trim();
      list = list.filter(p => p.patientNom.toLowerCase().includes(q));
    }

    // 2. Sort logic
    list.sort((a, b) => {
      const aRdvs = a.rdvs || [];
      const bRdvs = b.rdvs || [];

      // Sort by Most Recent Interaction
      if (this.sortMode === 'recent') {
        const aDate = this.getLastInteractionDate(aRdvs);
        const bDate = this.getLastInteractionDate(bRdvs);
        return bDate.getTime() - aDate.getTime();
      }

      // Sort by Most Interactions (Active)
      if (this.sortMode === 'active') {
        return bRdvs.length - aRdvs.length;
      }

      // Sort by Oldest Client (First seen)
      if (this.sortMode === 'oldest') {
        const aDate = this.getFirstInteractionDate(aRdvs);
        const bDate = this.getFirstInteractionDate(bRdvs);
        return aDate.getTime() - bDate.getTime();
      }

      // Sort by Newest Client (Recently registered)
      if (this.sortMode === 'newest') {
        const aDate = this.getFirstInteractionDate(aRdvs);
        const bDate = this.getFirstInteractionDate(bRdvs);
        return bDate.getTime() - aDate.getTime();
      }

      return 0;
    });

    return list;
  }

  private getLastInteractionDate(rdvs: any[]): Date {
    if (!rdvs.length) return new Date(0);
    const dates = rdvs.map(r => new Date(`${r.date}T${r.heure || '00:00'}`));
    return new Date(Math.max(...dates.map(d => d.getTime())));
  }

  private getFirstInteractionDate(rdvs: any[]): Date {
    if (!rdvs.length) return new Date(0);
    const dates = rdvs.map(r => new Date(`${r.date}T${r.heure || '00:00'}`));
    return new Date(Math.min(...dates.map(d => d.getTime())));
  }

  changeSort(mode: any) {
    this.sortMode = mode;
    this.cdr.detectChanges();
  }

  onSearch()   { this.cdr.detectChanges(); }
  clearSearch() { this.searchTerm = ''; this.cdr.detectChanges(); }

  // ════════════════════════════════════════════
  // QUICK STATS for browse header
  // ════════════════════════════════════════════

  get recentCount(): number {
    return this.patients.filter(p => this.getRecency(p.rdvs) === 'recent').length;
  }
  get mediumCount(): number {
    return this.patients.filter(p => this.getRecency(p.rdvs) === 'medium').length;
  }
  get oldCount(): number {
    return this.patients.filter(p => this.getRecency(p.rdvs) === 'old').length;
  }

  // ════════════════════════════════════════════
  // PRESCRIPTION MODAL
  // ════════════════════════════════════════════

  openPrescriptionModal(rdv: any) {
    this.selectedRdvForPrescription = rdv;
    this.resetForm();
    this.prescriptionSuccess = false;
    this.showPrescriptionModal = true;

    // Check if this RDV has an AI draft suggestion
    const drafts = this.getDraftsForRdv(rdv);
    if (drafts && drafts.length > 0) {
      this.modalDraft = drafts[0];
      this.showSuggestionInModal = true;
    } else {
      this.modalDraft = null;
      this.showSuggestionInModal = false;
    }
  }

  resetForm() {
    this.prescriptionForm = {
      medicaments: [{ nom: '', dose: '' }], frequence: 1, moments: [],
      avecRepas: 'après', dureePreset: '7j', dureeCustomNombre: 7, dureeCustomUnite: 'jours', notes: ''
    };
  }

  openPrescriptionModalWithDraft(rdv: any, draft: any) {
    this.openPrescriptionModal(rdv);
    this.applyDraftToForm(draft);
  }

  closePrescriptionModal() {
    this.showPrescriptionModal = false;
    this.selectedRdvForPrescription = null;
    this.showSuggestionInModal = false;
    this.showDraftDetailModal = false;
  }

  // AI Suggestion Actions
  dismissSuggestion() {
    this.showSuggestionInModal = false;
  }

  viewDraft() {
    this.showDraftDetailModal = true;
  }

  closeDraftDetail() {
    this.showDraftDetailModal = false;
  }

  applyDraftFromSuggestion() {
    if (this.modalDraft) {
      this.applyDraftToForm(this.modalDraft);
      this.showSuggestionInModal = false;
      this.showDraftDetailModal = false;
    }
  }

  addMedicament()             { this.prescriptionForm.medicaments.push({ nom: '', dose: '' }); }
  removeMedicament(i: number) { if (this.prescriptionForm.medicaments.length > 1) this.prescriptionForm.medicaments.splice(i, 1); }
  setFrequence(f: number)     { this.prescriptionForm.frequence = f; }
  setDureePreset(v: string)   { this.prescriptionForm.dureePreset = v; }
  toggleMoment(m: string)     { const i = this.prescriptionForm.moments.indexOf(m); i >= 0 ? this.prescriptionForm.moments.splice(i, 1) : this.prescriptionForm.moments.push(m); }
  isMomentSelected(m: string) { return this.prescriptionForm.moments.includes(m); }

  buildPosologie(): string {
    const { frequence, moments, avecRepas } = this.prescriptionForm;
    let pos = `${frequence}x par jour`;
    if (moments.length) pos += ` (${moments.join(', ')})`;
    const label = this.repasOptions.find(r => r.value === avecRepas)?.label || '';
    if (avecRepas !== 'libre' && label) pos += ` — ${label}`;
    return pos;
  }

  buildDuree(): string {
    const map: Record<string, string> = { '3j':'3 jours','5j':'5 jours','7j':'7 jours','10j':'10 jours','14j':'14 jours','1m':'1 mois' };
    return this.prescriptionForm.dureePreset !== 'custom'
      ? map[this.prescriptionForm.dureePreset] || ''
      : `${this.prescriptionForm.dureeCustomNombre} ${this.prescriptionForm.dureeCustomUnite}`;
  }

  isFormValid(): boolean {
    return this.prescriptionForm.medicaments.some(m => m.nom.trim() !== '') && !!this.prescriptionForm.dureePreset;
  }

  submitPrescription() {
    if (!this.isFormValid()) return;
    this.prescriptionLoading = true;

    const meds = this.prescriptionForm.medicaments
      .filter(m => m.nom.trim())
      .map(m => m.dose ? `${m.nom} ${m.dose}` : m.nom);

    const payload = {
      medecinId:   this.medecinId,
      medecinNom:  this.medecinNom,
      patientId:   this.selectedPatient.patientId,
      patientNom:  this.selectedPatient.patientNom,
      rdvId:       this.selectedRdvForPrescription?.id || '',
      medicaments: meds,
      posologie:   this.buildPosologie(),
      duree:       this.buildDuree(),
      notes:       this.prescriptionForm.notes
    };

    this.http.post('http://localhost:8080/api/prescriptions', payload).subscribe({
      next: () => {
        this.prescriptionLoading = false;
        this.prescriptionSuccess = true;
        this.loadPatientPrescriptions(this.selectedPatient.patientId);
        setTimeout(() => this.closePrescriptionModal(), 2000);
        this.cdr.detectChanges();
      },
      error: (err) => { console.error(err); this.prescriptionLoading = false; this.cdr.detectChanges(); }
    });
  }

  applyDraftToForm(draft: any) {
    if (!draft) return;

    const meds = (draft.medicaments || []).map((m: string) => {
      const parts = String(m).split(' ');
      if (parts.length <= 1) return { nom: m, dose: '' };
      const nom = parts.slice(0, -1).join(' ');
      const dose = parts[parts.length - 1];
      return { nom, dose };
    });

    this.prescriptionForm.medicaments = meds.length ? meds : [{ nom: '', dose: '' }];
    this.prescriptionForm.notes = draft.notes || '';

    if (draft.posologie) {
      const pos = String(draft.posologie);
      const freqMatch = pos.match(/(\d+)x/);
      if (freqMatch) this.prescriptionForm.frequence = Number(freqMatch[1]);

      const momentsMatch = pos.match(/\(([^)]+)\)/);
      if (momentsMatch) {
        this.prescriptionForm.moments = momentsMatch[1].split(',').map(s => s.trim()).filter(Boolean);
      }

      if (pos.includes('Avant')) this.prescriptionForm.avecRepas = 'avant';
      else if (pos.includes('Pendant')) this.prescriptionForm.avecRepas = 'pendant';
      else if (pos.includes('Apres')) this.prescriptionForm.avecRepas = 'apres';
      else if (pos.includes('A jeun')) this.prescriptionForm.avecRepas = 'jeun';
      else this.prescriptionForm.avecRepas = 'libre';
    }

    if (draft.duree) {
      const d = String(draft.duree).toLowerCase();
      if (d.includes('3')) this.prescriptionForm.dureePreset = '3j';
      else if (d.includes('5')) this.prescriptionForm.dureePreset = '5j';
      else if (d.includes('7')) this.prescriptionForm.dureePreset = '7j';
      else if (d.includes('10')) this.prescriptionForm.dureePreset = '10j';
      else if (d.includes('14')) this.prescriptionForm.dureePreset = '14j';
      else if (d.includes('mois')) this.prescriptionForm.dureePreset = '1m';
    }
  }

  sendDraftNow(draft: any) {
    const did = draft?.id || draft?._id;
    if (!did) return;
    this.http.put(`http://localhost:8080/api/prescriptions/${did}/send`, {}).subscribe({
      next: () => {
        const rdvId = draft.rdvId;
        const list = this.rdvDraftsMap[rdvId] || [];
        this.rdvDraftsMap[rdvId] = list.filter(d => (d.id || d._id) !== did);
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  // ════════════════════════════════════════════
  // TRACK BY
  // ════════════════════════════════════════════

  trackByPatientId(_: number, p: any) { return p.patientId; }

  // ════════════════════════════════════════════
  // HELPERS
  // ════════════════════════════════════════════

  getSortedRdvs(rdvs: any[]): any[] {
    if (!rdvs?.length) return [];
    return [...rdvs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  getConfirmedRdvs(rdvs: any[]): any[] {
    return this.getSortedRdvs(rdvs).filter(r => r.statut === 'CONFIRME');
  }

  getUpcomingConfirmedRdvs(rdvs: any[]): any[] {
    return this.getConfirmedRdvs(rdvs).filter(r => !this.isPast(r.date, r.heure));
  }

  getPastConfirmedRdvs(rdvs: any[]): any[] {
    return this.getConfirmedRdvs(rdvs).filter(r => this.isPast(r.date, r.heure));
  }

  getAnnuledRdvs(rdvs: any[]): any[] {
    return this.getSortedRdvs(rdvs).filter(r => r.statut === 'ANNULE' || r.statut === 'ABSENT');
  }

  getRecency(rdvs: any[]): string {
    if (!rdvs?.length) return 'old';
    const latest = rdvs.map(r => new Date(r.date).getTime()).filter(t => !isNaN(t)).sort((a, b) => b - a)[0];
    if (!latest) return 'old';
    const days = Math.floor((Date.now() - latest) / 86400000);
    return days <= 30 ? 'recent' : days <= 90 ? 'medium' : 'old';
  }

  countByStatut(rdvs: any[], statut: string): number {
    return rdvs?.filter(r => r.statut === statut).length ?? 0;
  }

  getInitial(nom: string): string {
    return (nom || 'P').charAt(0).toUpperCase();
  }

  getLastRdv(rdvs: any[]): string {
    if (!rdvs?.length) return '';
    const confirmed = rdvs.filter(r => r.statut === 'CONFIRME');
    const src = confirmed.length ? confirmed : rdvs;
    return [...src].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]?.date || '';
  }

  formatDate(date: string): string {
    if (!date) return 'Aucun RDV';
    const months = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    const d = new Date(date);
    if (isNaN(d.getTime())) return '—';
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  formatDateShort(dateStr: string): { day: string, month: string } {
    if (!dateStr) return { day: '--', month: '---' };
    const date = new Date(dateStr);
    const months = ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'];
    return {
      day: date.getDate().toString().padStart(2, '0'),
      month: months[date.getMonth()]
    };
  }

  getRdvEta(rdv: any): string {
    if (!rdv.date) return '—';
    const rdvDate = new Date(`${rdv.date}T${rdv.heure || '00:00'}`);
    const now = new Date();
    const diffMs = rdvDate.getTime() - now.getTime();

    if (diffMs < 0) {
      const days = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
      return days === 0 ? "Aujourd'hui" : `Il y a ${days} j`;
    }

    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days === 0) return "Aujourd'hui";
    if (days === 1) return 'Demain';
    return `Dans ${days} jours`;
  }
}