import { Component, OnInit, OnDestroy, ChangeDetectorRef, Output, EventEmitter, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-suggestions-ia',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './suggestions-ia.component.html',
  styleUrls: ['./suggestions-ia.component.css']
})
export class SuggestionsIaComponent implements OnInit, OnDestroy {
  @Input() preSelectedPatient: any = null;
  @Output() navigateTo = new EventEmitter<{section: string, data?: any}>();

  medecinId: string = '';
  medecinNom: string = '';
  rdvsWithAi: any[] = [];
  patients: any[] = [];
  selectedPatient: any = null;
  selectedRdvDetail: any = null;
  loading = true;
  draftCount = 0;

  mode: 'browse' | 'detail' = 'browse';
  searchTerm: string = '';
  showPrescriptionModal = false;
  loadingSuggestion = false;
  prescriptionSuggestion: any = null;
  selectedRdv: any = null;

  showRxDraftModal = false;
  rxPrescriptionSuccess = false;
  rxPrescriptionLoading = false;
  rxSelectedRdvForPrescription: any = null;
  showDraftNamePrompt = false;
  draftNameInput = '';
  rxDrafts: any[] = [];

  // Draft renaming state
  showRenameDraftPrompt = false;
  draftToRename: any = null;
  renameDraftInput = '';

  // Draft deleting state
  showDeleteDraftPrompt = false;
  draftToDeleteId: string | null = null;

  countdownTimer: any;
  countdownText: string = '';

  rxPrescriptionForm = {
    medicaments: [{ nom: '', dose: '' }],
    frequence: 1,
    moments: [] as string[],
    avecRepas: 'apres',
    dureePreset: '7j',
    dureeCustomNombre: 7,
    dureeCustomUnite: 'jours',
    notes: ''
  };

  rxDureePresets = [
    { label: '3 jours', value: '3j' },
    { label: '5 jours', value: '5j' },
    { label: '7 jours', value: '7j' },
    { label: '10 jours', value: '10j' },
    { label: '14 jours', value: '14j' },
    { label: '1 mois', value: '1m' },
    { label: 'Autre', value: 'custom' }
  ];

  rxMomentsList = ['Matin', 'Midi', 'Soir', 'Nuit'];

  rxRepasOptions = [
    { label: 'Avant les repas', value: 'avant' },
    { label: 'Pendant les repas', value: 'pendant' },
    { label: 'Apres les repas', value: 'apres' },
    { label: 'A jeun', value: 'jeun' },
    { label: 'Sans contrainte', value: 'libre' }
  ];

  private readonly diseaseLabelMap: Record<string, string> = {
    'Common Cold': 'Rhume', 'Dengue': 'Dengue', 'Typhoid': 'Fièvre typhoïde', 
    'Malaria': 'Paludisme', 'Allergy': 'Allergie', 'Drug Reaction': 'Réaction médicamenteuse',
    'AIDS': 'SIDA', 'Chicken pox': 'Varicelle', 'Heart attack': 'Crise cardiaque',
    'Hypertension ': 'Hypertension', 'Varicose veins': 'Varices', 'Acne': 'Acné',
    'Psoriasis': 'Psoriasis', 'Impetigo': 'Impétigo', 'Fungal infection': 'Infection fongique',
    'Migraine': 'Migraine', 'Paralysis (brain hemorrhage)': 'Paralysie',        
    'Hepatitis A': 'Hépatite A', 'Hepatitis B': 'Hépatite B', 'Hepatitis C': 'Hépatite C',
    'Hepatitis D': 'Hépatite D', 'Hepatitis E': 'Hépatite E',
    'Alcoholic hepatitis': 'Hépatite alcoolique', 'Jaundice': 'Jaunisse',      
    'Gastroenteritis': 'Gastro-entérite', 'GERD': 'RGO',
    'Peptic ulcer diseae': 'Ulcère gastroduodénal', 'Dimorphic hemmorhoids(piles)': 'Hémorroïdes',
    'Bronchial Asthma': 'Asthme bronchique', 'Tuberculosis': 'Tuberculose',     
    'Pneumonia': 'Pneumonie', 'Diabetes ': 'Diabète',
    'Hypothyroidism': 'Hypothyroïdie', 'Hyperthyroidism': 'Hyperthyroïdie',   
    'Hypoglycemia': 'Hypoglycémie', 'Arthritis': 'Arthrite',
    'Osteoarthritis': 'Arthrose', 'Urinary tract infection': 'Infection urinaire'
  };

  private readonly precautionTranslationMap: Record<string, string> = {
    // Varicose veins
    'lie down flat and raise the leg high': 'S\'allonger et surélever les jambes',
    'use ointments': 'Utiliser des pommades locales',
    'use vein compression': 'Utiliser des bas de compression veineuse',
    'dont stand still for long': 'Éviter de rester debout trop longtemps',
    'elevate legs': 'Surélever les jambes',
    // General
    'drink plenty of water': 'Boire beaucoup d\'eau',
    'take rest': 'Se reposer',
    'avoid cold food': 'Éviter les aliments froids',
    'wash hands through the day': 'Se laver les mains régulièrement',
    'use detol or neem in bathing water': 'Utiliser un savon antiseptique pour la douche',
    'keep infected area dry': 'Garder la zone infectée au sec',
    'use clean cloths': 'Porter des vêtements propres',
    'avoid public places': 'Éviter les lieux publics',
    'maintain hygiene': 'Maintenir une bonne hygiène',
    'exercise': 'Faire de l\'exercice régulièrement',
    'have balanced diet': 'Avoir une alimentation équilibrée',
    'reduce stress': 'Réduire le stress',
    'avoid cold': 'Éviter le froid',
    'avoid smoking': 'Éviter de fumer',
    'avoid alcohol': 'Éviter l\'alcool',
    'get lots of rest': 'Se reposer suffisamment',
    'use sunscreen': 'Utiliser de la crème solaire',
    'cold baths': 'Prendre des bains froids',
    'anti itch medicine': 'Prendre un antihistaminique',
    'avoid scratching': 'Éviter de se gratter',
    'wear loose clothing': 'Porter des vêtements amples',
    'take otc pain reliver': 'Prendre un analgésique sans ordonnance',
    'rest and lie down': 'Se reposer allongé',
    'keep yourself clean': 'Maintenir une bonne hygiène corporelle',
    'no medications are needed': 'Aucun médicament nécessaire',
    'use asprin': 'Utiliser de l\'aspirine',
    'checkup': 'Effectuer un bilan médical',
    'eat healthy': 'Manger sainement',
    'meditation': 'Pratiquer la méditation',
    'diet': 'Suivre un régime alimentaire adapté',
    'yoga': 'Pratiquer le yoga',
    'exercise regularly': 'Faire de l\'exercice régulièrement',
    'have light food': 'Manger léger',
    'avoid fatty spicy food': 'Éviter les aliments gras et épicés',
    'medication': 'Suivre le traitement prescrit',
    'surgery': 'Envisager une intervention chirurgicale',
    'physical activity': 'Pratiquer une activité physique',
    'salt baths': 'Faire des bains de sel',
    'cut and burn': 'Excision et cautérisation (avis médical requis)',
    'use hand sanitizer': 'Utiliser un gel hydroalcoolique',
    'cover nose and mouth': 'Se couvrir le nez et la bouche',
    'consume probiotic food': 'Consommer des aliments probiotiques',
    'eliminate milk': 'Éviter le lait',
    'limit alcohol': 'Limiter l\'alcool',
    'consume witch hazel': 'Utiliser de l\'hamamélis',
    'warm bath with epsom salt': 'Bain chaud au sel d\'Epsom',
    'consume alovera juice': 'Boire du jus d\'aloès',
    'drink vitamin c rich drinks': 'Boire des boissons riches en vitamine C',
    'take vapour': 'Faire des inhalations de vapeur',
    'use neem in bathing': 'Utiliser du neem dans le bain',
    'consume neem leaves': 'Consommer des feuilles de neem',
    'use heating pad or cold pack': 'Appliquer du chaud ou du froid',
    'massage': 'Pratiquer des massages',
    'use lemon balm': 'Utiliser de la mélisse',
    'take radioactive iodine treatment': 'Traitement à l\'iode radioactif',
    'increase vitamin c intake': 'Augmenter l\'apport en vitamine C',
    'drink cranberry juice': 'Boire du jus de canneberge',
    'take probiotics': 'Prendre des probiotiques',
    'avoid open cuts': 'Éviter les coupures ouvertes',
    'wear ppe if possible': 'Porter des protections individuelles',
    'eat high calorie vegitables': 'Manger des légumes caloriques',
    'antiboitic therapy': 'Antibiothérapie',
    'vaccination': 'Se faire vacciner',
    'consume milk thistle': 'Consommer du chardon-Marie',
    'eat fruits and high fiberous food': 'Manger des fruits et fibres',
    'stop alcohol consumption': 'Arrêter la consommation d\'alcool',
    'drink papaya leaf juice': 'Boire du jus de feuilles de papaye',
    'chew or swallow asprin': 'Mâcher ou avaler de l\'aspirine',
    'keep calm': 'Garder son calme',
    'stop eating solid food for while': 'Arrêter les aliments solides temporairement',
    'try taking small sips of water': 'Prendre de petites gorgées d\'eau',
    'ease back into eating': 'Reprendre l\'alimentation progressivement',
    'use polaroid glasses in sun': 'Utiliser des lunettes polarisantes au soleil',
    'cover mouth': 'Se couvrir la bouche'
  };

  private readonly symptomLabelMap: Record<string, string> = {
    'chest pain': 'Douleur thoracique',
    'swelling joints': 'Gonflement des articulations',
    'prominent veins on calf': 'Veines apparentes au mollet',
    'swollen blood vessels': 'Vaisseaux sanguins gonflés',
    'swollen extremeties': 'Extrémités gonflées',
    'fatigue': 'Fatigue',
    'weakness in limbs': 'Faiblesse des membres',
    'headache': 'Maux de tête',
    'high fever': 'Fièvre élevée',
    'nausea': 'Nausée',
    'vomiting': 'Vomissements',
    'cough': 'Toux',
    'breathlessness': 'Essoufflement',
    'abdominal pain': 'Douleur abdominale',
    'back pain': 'Douleur dorsale',
    'joint pain': 'Douleur articulaire',
    'muscle pain': 'Douleur musculaire',
    'diarrhée': 'Diarrhée',
    'constipation': 'Constipation',
    'skin rash': 'Éruption cutanée',
    'itching': 'Démangeaisons',
    'chills': 'Frissons',
    'dizziness': 'Étourdissements',
    'loss of appetite': 'Perte d\'appétit',
    'restlessness': 'Agitation',
    'anxiety': 'Anxiété',
    'depression': 'Dépression',
    'visual disturbances': 'Troubles visuels',
    'blurred and distorted vision': 'Vision floue et déformée',
    'lack of concentration': 'Manque de concentration',
    'neck pain': 'Douleur à la nuque',
    'stiff neck': 'Raideur de la nuque',
    'excessive hunger': 'Faim excessive',
    'cold hands and feets': 'Mains et pieds froids',
    'weight gain': 'Prise de poids',
    'fast heart rate': 'Rythme cardiaque rapide',
    'mood swings': 'Sautes d\'humeur',
    'sweating': 'Transpiration',
    'mild fever': 'Fièvre légère',
    'fever': 'Fièvre',
    'indigestion': 'Indigestion',
    'acidity': 'Acidité',
    'irritability': 'Irritabilité',
    'bruising': 'Ecchymose',
    'obesity': 'Obésité',
    'swollen legs': 'Jambes gonflées',
    'cramps': 'Crampes'
  };

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private router: Router) {}

  ngOnInit(): void {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    this.medecinId = user.userId || user.id || user._id || '';
    this.medecinNom = (user.nom || '').replace(/^Dr\.\s*/i, '').trim();
    this.loadDraftCount();
    this.loadRdvsWithAi();

    // Handle pre-selected patient from prescriptions
    if (this.preSelectedPatient) {
      console.log('[IA] Pre-selected patient:', this.preSelectedPatient);
      // Auto-select patient for the drafting view
      this.selectedPatient = {
        id: this.preSelectedPatient.patientId,
        nom: this.preSelectedPatient.patientNom
      };
      this.mode = 'detail'; // Jump straight to detail drafting mode
    }
  }

  ngOnDestroy(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
    }
  }

  loadRdvsWithAi(): void {
    this.loading = true;
    this.http.get<any[]>(`${environment.apiUrl}/api/rendezvous/medecin/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          // Debug: log all RDVs to see what fields are present
          console.log('[SuggestionsIA] All RDVs for doctor:', data.length);
          console.log('[SuggestionsIA] RDVs with shareAiDiagnosis:', data.filter(r => r.shareAiDiagnosis).length);
          
          this.rdvsWithAi = data
            .filter(r => r.shareAiDiagnosis && r.aiDiagnosis)
            .sort((a, b) => {
              const da = new Date(`${a?.date || ''}T${a?.heure || '00:00'}`).getTime();
              const db = new Date(`${b?.date || ''}T${b?.heure || '00:00'}`).getTime();
              return db - da;
            });
            
          console.log('[SuggestionsIA] Filtered AI RDVs:', this.rdvsWithAi.length);
          this.groupRdvsByPatient();
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => { this.loading = false; this.cdr.detectChanges(); }        
      });
  }

  groupRdvsByPatient(): void {
    const map = new Map<string, any>();
    this.rdvsWithAi.forEach(rdv => {
      const name = rdv.patientNom || 'Inconnu';
      if (!map.has(name)) {
        map.set(name, {
          name: name,
          avatar: name.charAt(0).toUpperCase(),
          rdvs: [],
          latestDate: rdv.date,
          latestStatus: rdv.statut
        });
      }
      map.get(name).rdvs.push(rdv);
    });
    
    this.patients = Array.from(map.values()).sort((a, b) => {
        const da = new Date(a.latestDate).getTime();
        const db = new Date(b.latestDate).getTime();
        return db - da; // most recent first
    });
  }

  filteredPatients() {
    if (!this.searchTerm.trim()) return this.patients;
    const term = this.searchTerm.toLowerCase();
    return this.patients.filter(p => 
      p.name.toLowerCase().includes(term)
    );
  }

  onSearch() {
  }

  clearSearch() {
    this.searchTerm = '';
  }

  openPatient(patient: any) {
    this.selectedPatient = patient;
    this.selectedRdvDetail = patient.rdvs[0];
    this.mode = 'detail';
    this.loadDraftsForRdv(this.selectedRdvDetail);
    this.startCountdown();
  }

  selectPatient(patient: any) {
    this.selectedPatient = patient;
    this.selectedRdvDetail = patient.rdvs[0];
    this.loadDraftsForRdv(this.selectedRdvDetail);
    this.startCountdown();
  }

  selectReport(rdv: any) {
    this.selectedRdvDetail = rdv;
    this.loadDraftsForRdv(rdv);
    this.startCountdown();
  }

  goBack() {
    this.mode = 'browse';
    this.selectedPatient = null;
  }

  voirDossier() {
    if (this.selectedPatient) {
      // Navigates to the correct "patients" section in medecin-dashboard
      const dataPayload = { patientId: this.selectedPatient.patientId, patientNom: this.selectedPatient.name };
      this.navigateTo.emit({ section: 'patients', data: dataPayload });
    }
  }

  loadingText: string = 'Suggestions IA';

  getPrescriptionSuggestion(rdv: any) {
    this.loadingSuggestion = true;
    this.loadingText = 'Analyse...';
    this.selectedRdv = rdv;

    // Change text after 3s to show progress
    const timer = setTimeout(() => {
      if (this.loadingSuggestion) this.loadingText = 'Analyse approfondie...';
    }, 3000);

    // Call Flask AI directly for speed (avoids Spring Boot proxy hop)
    this.http.post(`${environment.aiUrl}/suggest-prescription`, { disease: rdv.aiDiagnosis })
      .subscribe({
        next: (data: any) => {
          clearTimeout(timer);
          this.prescriptionSuggestion = data;
          this.showPrescriptionModal = true;
          this.loadingSuggestion = false;
          this.cdr.detectChanges();
        },
        error: () => {
          // Fallback to Spring Boot proxy if Flask not reachable directly
          this.http.post(`${environment.apiUrl}/api/ai/suggest-prescription`, { disease: rdv.aiDiagnosis })
            .subscribe({
              next: (data: any) => {
                clearTimeout(timer);
                this.prescriptionSuggestion = data;
                this.showPrescriptionModal = true;
                this.loadingSuggestion = false;
                this.cdr.detectChanges();
              },
              error: () => { 
                clearTimeout(timer);
                this.loadingSuggestion = false; 
                this.cdr.detectChanges(); 
              }
            });
        }
      });
  }

  createDraft() {
    this.showPrescriptionModal = false;
    this.openRxDraftModal(this.selectedRdvDetail);
  }

  openRxDraftModal(rdv: any) {
    this.rxSelectedRdvForPrescription = rdv;
    this.rxPrescriptionSuccess = false;
    this.rxPrescriptionLoading = false;
    this.resetRxForm();
    this.applyAiSuggestionToForm();
    this.showRxDraftModal = true;
  }

  closeRxDraftModal() {
    this.showRxDraftModal = false;
    this.rxSelectedRdvForPrescription = null;
    this.showDraftNamePrompt = false;
  }

  addRxMedicament() {
    this.rxPrescriptionForm.medicaments.push({ nom: '', dose: '' });
  }

  removeRxMedicament(i: number) {
    if (this.rxPrescriptionForm.medicaments.length > 1) {
      this.rxPrescriptionForm.medicaments.splice(i, 1);
    }
  }

  setRxFrequence(f: number) {
    this.rxPrescriptionForm.frequence = f;
  }

  setRxDureePreset(v: string) {
    this.rxPrescriptionForm.dureePreset = v;
  }

  toggleRxMoment(m: string) {
    const i = this.rxPrescriptionForm.moments.indexOf(m);
    if (i >= 0) {
      this.rxPrescriptionForm.moments.splice(i, 1);
    } else {
      this.rxPrescriptionForm.moments.push(m);
    }
  }

  isRxMomentSelected(m: string) {
    return this.rxPrescriptionForm.moments.includes(m);
  }

  buildRxPosologie(): string {
    const { frequence, moments, avecRepas } = this.rxPrescriptionForm;
    let pos = `${frequence}x par jour`;
    if (moments.length) pos += ` (${moments.join(', ')})`;
    const label = this.rxRepasOptions.find(r => r.value === avecRepas)?.label || '';
    if (avecRepas !== 'libre' && label) pos += ` — ${label}`;
    return pos;
  }

  buildRxDuree(): string {
    const map: Record<string, string> = { '3j':'3 jours','5j':'5 jours','7j':'7 jours','10j':'10 jours','14j':'14 jours','1m':'1 mois' };
    return this.rxPrescriptionForm.dureePreset !== 'custom'
      ? map[this.rxPrescriptionForm.dureePreset] || ''
      : `${this.rxPrescriptionForm.dureeCustomNombre} ${this.rxPrescriptionForm.dureeCustomUnite}`;
  }

  isRxFormValid(): boolean {
    return this.rxPrescriptionForm.medicaments.some(m => m.nom.trim() !== '') && !!this.rxPrescriptionForm.dureePreset;
  }

  openDraftNamePrompt() {
    if (!this.isRxFormValid()) return;
    this.draftNameInput = this.getDefaultDraftName();
    this.showDraftNamePrompt = true;
  }

  cancelDraftNamePrompt() {
    this.showDraftNamePrompt = false;
  }

  confirmDraftNamePrompt() {
    this.showDraftNamePrompt = false;
    this.saveDraftToBackend(this.draftNameInput);
  }

  private saveDraftToBackend(name: string) {
    this.rxPrescriptionLoading = true;

    const meds = this.rxPrescriptionForm.medicaments
      .filter(m => m.nom.trim())
      .map(m => m.dose ? `${m.nom} ${m.dose}` : m.nom);

    const payload = {
      medecinId: this.medecinId,
      medecinNom: this.medecinNom,
      patientId: this.selectedRdvDetail?.patientId,
      patientNom: this.selectedRdvDetail?.patientNom,
      rdvId: this.rxSelectedRdvForPrescription?.id || '',
      medicaments: meds,
      posologie: this.buildRxPosologie(),
      duree: this.buildRxDuree(),
      notes: this.rxPrescriptionForm.notes,
      type: 'draft_suggestion',
      titre: (name || '').trim() || this.getDefaultDraftName()
    };

    this.http.post(`${environment.apiUrl}/api/prescriptions`, payload).subscribe({
      next: (saved: any) => {
        this.rxPrescriptionLoading = false;
        this.rxPrescriptionSuccess = true;
        if (saved) {
          this.rxDrafts.unshift(saved);
        }
        this.loadDraftCount();
        setTimeout(() => this.closeRxDraftModal(), 2000);
        this.cdr.detectChanges();
      },
      error: () => { this.rxPrescriptionLoading = false; this.cdr.detectChanges(); }
    });
  }

  getDraftsForSelectedRdv(): any[] {
    const rdv = this.selectedRdvDetail;
    const rid = rdv?.id || rdv?._id;
    if (!rid) return [];
    return this.rxDrafts.filter(d => d.rdvId === rid);
  }

  private loadDraftsForRdv(rdv: any) {
    const rid = rdv?.id || rdv?._id;
    if (!rid) { this.rxDrafts = []; return; }
    this.http.get<any[]>(`${environment.apiUrl}/api/prescriptions/rdv/${rid}?type=draft_suggestion`)
      .subscribe({
        next: (data) => { this.rxDrafts = data || []; this.cdr.detectChanges(); },
        error: () => { this.rxDrafts = []; this.cdr.detectChanges(); }
      });
  }

  deleteDraft(draftId: string, event?: Event) {
    if(event) event.stopPropagation();
    this.draftToDeleteId = draftId;
    this.showDeleteDraftPrompt = true;
  }

  confirmDeleteDraft() {
    if (!this.draftToDeleteId) return;
    this.http.delete(`${environment.apiUrl}/api/prescriptions/${this.draftToDeleteId}`).subscribe({
      next: () => {
        this.rxDrafts = this.rxDrafts.filter(d => d.id !== this.draftToDeleteId);
        this.loadDraftCount();
        this.showDeleteDraftPrompt = false;
        this.draftToDeleteId = null;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Failed to delete draft', err)
    });
  }

  cancelDeleteDraft() {
    this.showDeleteDraftPrompt = false;
    this.draftToDeleteId = null;
  }

  openRenamePrompt(draft: any, event?: Event) {
    if(event) event.stopPropagation();
    this.draftToRename = draft;
    this.renameDraftInput = draft.titre || draft.name || '';
    this.showRenameDraftPrompt = true;
  }

  cancelRenameDraft() {
    this.showRenameDraftPrompt = false;
    this.draftToRename = null;
  }

  confirmRenameDraft() {
    if (!this.draftToRename || !this.renameDraftInput.trim()) return;
    
    const payload = { titre: this.renameDraftInput.trim() };
    this.http.put(`${environment.apiUrl}/api/prescriptions/${this.draftToRename.id}/titre`, payload)
      .subscribe({
        next: (updatedDraft: any) => {
          const index = this.rxDrafts.findIndex(d => d.id === this.draftToRename.id);
          if (index !== -1) {
            this.rxDrafts[index] = updatedDraft;
          }
          this.showRenameDraftPrompt = false;
          this.draftToRename = null;
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Failed to rename draft', err)
      });
  }

  private loadDraftCount() {
    if (!this.medecinId) return;
    this.http.get<any[]>(`${environment.apiUrl}/api/prescriptions/medecin/${this.medecinId}?type=draft_suggestion`)
      .subscribe({
        next: (data) => { this.draftCount = (data || []).length; this.cdr.detectChanges(); },
        error: () => { this.draftCount = 0; this.cdr.detectChanges(); }
      });
  }

  private getDefaultDraftName(): string {
    const count = this.getDraftsForSelectedRdv().length + 1;
    const dateLabel = this.selectedRdvDetail?.date ? this.formatDate(this.selectedRdvDetail.date) : '';
    return `Ordonnance ${count}${dateLabel ? ' - ' + dateLabel : ''}`;
  }

  private resetRxForm() {
    this.rxPrescriptionForm = {
      medicaments: [{ nom: '', dose: '' }],
      frequence: 1,
      moments: [],
      avecRepas: 'apres',
      dureePreset: '7j',
      dureeCustomNombre: 7,
      dureeCustomUnite: 'jours',
      notes: ''
    };
  }

  private applyAiSuggestionToForm() {
    const sugg = this.prescriptionSuggestion;
    if (!sugg) return;

    if (sugg.medications && sugg.medications.length > 0) {
      this.rxPrescriptionForm.medicaments = sugg.medications.map((m: any) => ({
        nom: m.name || '',
        dose: m.dose || ''
      }));

      const freqText = String(sugg.medications[0].frequency || '').toLowerCase();
      const freqMatch = freqText.match(/(\d+)/);
      if (freqMatch) {
        this.rxPrescriptionForm.frequence = Math.max(1, Math.min(4, Number(freqMatch[1])));
      }

      const durText = String(sugg.medications[0].duration || '').toLowerCase();
      const durMatch = durText.match(/(\d+)/);
      if (durMatch) {
        const days = Number(durMatch[1]);
        if (durText.includes('jour')) {
          if (days === 3) this.rxPrescriptionForm.dureePreset = '3j';
          else if (days === 5) this.rxPrescriptionForm.dureePreset = '5j';
          else if (days === 7) this.rxPrescriptionForm.dureePreset = '7j';
          else if (days === 10) this.rxPrescriptionForm.dureePreset = '10j';
          else if (days === 14) this.rxPrescriptionForm.dureePreset = '14j';
          else {
            this.rxPrescriptionForm.dureePreset = 'custom';
            this.rxPrescriptionForm.dureeCustomNombre = days;
            this.rxPrescriptionForm.dureeCustomUnite = 'jours';
          }
        } else if (durText.includes('mois')) {
          if (days === 1) this.rxPrescriptionForm.dureePreset = '1m';
          else {
            this.rxPrescriptionForm.dureePreset = 'custom';
            this.rxPrescriptionForm.dureeCustomNombre = days;
            this.rxPrescriptionForm.dureeCustomUnite = 'mois';
          }
        }
      }
    }

    if (sugg.precautions && sugg.precautions.length > 0) {
      this.rxPrescriptionForm.notes = '- ' + sugg.precautions.join('\n- ');
    }
  }

  getInitial(name: string): string {
    return name ? name.charAt(0).toUpperCase() : 'U';
  }

  getRecency(rdvs: any[]): string {
    if(!rdvs || rdvs.length === 0) return 'old';
    const lastRdvDate = new Date(rdvs[0].date);
    const diffTime = Math.abs(new Date().getTime() - lastRdvDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    if (diffDays <= 7) return 'recent';
    if (diffDays <= 30) return 'medium';
    return 'old';
  }

  translatePrecaution(text: string): string | null {
    const key = (text || '').toLowerCase().trim();
    if (key.includes('consult') || key.includes('doctor') || key.includes('hospital') || key.includes('ambulance') || key.includes('follow up')) {
      return null;
    }
    return this.precautionTranslationMap[key] || text;
  }

  translatePriority(priority: string): string {
    const map: Record<string, string> = {
      'LOW': 'FAIBLE', 'MEDIUM': 'MODÉRÉE', 'HIGH': 'ÉLEVÉE',
      'low': 'FAIBLE', 'medium': 'MODÉRÉE', 'high': 'ÉLEVÉE'
    };
    return map[priority] || priority;
  }

  toFrench(disease: string): string {
    return this.diseaseLabelMap[disease] || disease;
  }

  toFrenchSymptom(symptom: string): string {
    const normalized = this.normalizeLabel(symptom);
    if (!normalized) return '';
    return this.symptomLabelMap[normalized] || this.humanizeSymptom(normalized);
  }

  getConfidenceColor(c: number): string {
    if (c >= 60) return '#22c55e'; // Pure Green 
    if (c >= 40) return '#f59e0b'; // Amber
    return '#ef4444'; // Red
  }

  getConfidenceGradient(c: number): string {
    if (c >= 60) return 'linear-gradient(90deg, #15803d 0%, #4ade80 100%)';
    if (c >= 40) return 'linear-gradient(90deg, #d97706 0%, #fbbf24 100%)';
    return 'linear-gradient(90deg, #dc2626 0%, #f87171 100%)';
  }

  confidencePercent(value: any): number {
    const n = Number(value);
    if (Number.isNaN(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  confidenceLabel(c: number): string {
    if (c >= 60) return 'Confiance élevée';
    if (c >= 40) return 'Confiance modérée';
    return 'Confiance faible';
  }

  getConfidenceRingOffset(confidence: number): number {
    const clamped = Math.max(0, Math.min(confidence, 100));
    const circumference = 326.73; // Circumference for r=52 (2 * pi * 52)
    return Number((circumference - (clamped / 100) * circumference).toFixed(2));
  }

  formatDate(date: string): string {
    const d = new Date(date);
    if (isNaN(d.getTime())) return date;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  isRdvPassed(dateStr: string, heureStr: string): boolean {
    if (!dateStr) return false;
    try {
      const rdvDate = new Date(`${dateStr}T${heureStr || '00:00'}:00`);
      return rdvDate.getTime() < new Date().getTime();
    } catch(e) {
      return false;
    }
  }

  startCountdown() {
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.updateCountdownText();
    this.countdownTimer = setInterval(() => this.updateCountdownText(), 1000);
  }
  
  updateCountdownText() {
    if (!this.selectedRdvDetail) return;
    const rdvDateStr = this.selectedRdvDetail.date;
    const rdvTimeStr = this.selectedRdvDetail.heure || '00:00';
    if (!rdvDateStr) return;
    
    const rdvDate = new Date(`${rdvDateStr}T${rdvTimeStr}:00`).getTime();
    const now = new Date().getTime();
    const diff = rdvDate - now;
    
    if (diff < 0) {
      this.countdownText = 'Terminé';
      clearInterval(this.countdownTimer);
      return;
    }
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    
    let text = '';
    if (days > 0) text += `${days}j `;
    text += `${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;
    
    this.countdownText = text;
    this.cdr.detectChanges();
  }

  private normalizeLabel(value: string): string {
    return (value || '')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/_/g, ' ')
      .replace(/[()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private humanizeSymptom(symptom: string): string {
    return symptom.replace(/\b\w/g, ch => ch.toUpperCase());
  }

  // Stats getters
  get recentCount() { return this.patients.filter(p => this.getRecency(p.rdvs) === 'recent').length; }
  get mediumCount() { return this.patients.filter(p => this.getRecency(p.rdvs) === 'medium').length; }
  get oldCount() { return this.patients.filter(p => this.getRecency(p.rdvs) === 'old').length; }

  getAverageConfidence(): number {
    if (this.rdvsWithAi.length === 0) return 0;
    const sum = this.rdvsWithAi.reduce((acc, rdv) => acc + (this.confidencePercent(rdv.aiConfidence) || 0), 0);
    return Math.round(sum / this.rdvsWithAi.length);
  }
}
