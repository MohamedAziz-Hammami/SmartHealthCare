import { Component, OnInit, OnDestroy, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { DoctorModalComponent } from '../doctor-modal/doctor-modal.component';

@Component({
  selector: 'app-accueil',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './accueil.html',
  styleUrl: './accueil.css'
})
export class AccueilComponent implements OnInit, OnDestroy {
  @Output() doctorSelected = new EventEmitter<{ doctor: any, rect: DOMRect }>();
  @Output() navigateToHistorique = new EventEmitter<void>();
  @Output() navigateToRdvFromPopup = new EventEmitter<void>();

  lastClickedCard: HTMLElement | null = null;

  patientId: string = '';
  patientNom: string = '';
  groupeSanguin: string = '';
  todayLabel: string = '';

  medecins: any[] = [];
  filteredMedecins: any[] = [];
  searchNom: string = '';
  searchLocation: string = '';
  searchSpecialite: string = '';
  hasSearched: boolean = false;
  showAllSpecialites: boolean = false;
  allSpecialites: string[] = [];
  visibleDoctorsCount: number = 6;

  rdvs: any[] = [];
  medecinsSuggeres: any[] = [];
  prochainMedecinDisponible: any = null;
  loading: boolean = true;
  stats = { total: 0, confirmes: 0, medecinsDifferents: 0 };

  bmiPoids: number | null = null;
  bmiTaille: number | null = null;
  bmiResult: number | null = null;
  bmiCategory: string = '';
  bmiColor: string = '';
  bmiAdvice: string = '';

  tensionSystolique: number | null = null;
  tensionDiastolique: number | null = null;
  tensionResult: string = '';
  tensionColor: string = '';
  tensionAdvice: string = '';
  tensionIcon: string = '';

  citationDuJour: string = '';
  citationAuteur: string = '';

  /* Timer Popup state */
  showTimerPopup: boolean = false;
  nextRdvPopup: any = null;
  popupTimerInterval: any;
  countdownDaysDisplay: string = '00';
  countdownHoursDisplay: string = '00';
  countdownMinutesDisplay: string = '00';
  countdownSecondsDisplay: string = '00';

  /* Rating Pill state */
  showRatingPill: boolean = false;
  pendingRatingRdv: any = null;
  showRatingModal: boolean = false;
  ratingStars: number = 0;
  ratingHoverStar: number = 0;
  ratingComment: string = '';
  ratingAnonymous: boolean = false;
  ratingSubmitting: boolean = false;
  ratingSubmitted: boolean = false;

  /* Real-time weather (Open-Meteo) */
  weatherLoading = true;
  weatherError = false;
  meteoCity = 'Tunis';
  meteoTemp: number | null = null;
  meteoConditionCode: number | null = null;
  meteoConditionLabel = '';
  meteoConseils: string[] = [];

  private readonly quickTags = ['Médecine Générale', 'Cardiologie', 'Dentiste', 'Dermatologie', 'Pédiatrie', 'Neurologie', 'Psychiatrie', 'Gynécologie', 'Orthopédie', 'Ophtalmologie'];

  private readonly healthTips = [
    { tip: "Buvez au moins 1,5 à 2 litres d'eau par jour pour maintenir une bonne hydratation.", auteur: 'OMS' },
    { tip: 'Une marche de 30 minutes par jour réduit le risque de maladies cardiaques de 35%.', auteur: 'American Heart Association' },
    { tip: 'Dormez entre 7 et 9 heures par nuit pour favoriser la récupération et la mémoire.', auteur: 'National Sleep Foundation' },
    { tip: 'Consommez 5 portions de fruits et légumes par jour pour un apport optimal en vitamines.', auteur: 'OMS' },
    { tip: 'Limitez le sel à 5g par jour pour protéger votre cœur et réduire la pression artérielle.', auteur: 'OMS' },
    { tip: 'Une bonne hygiène bucco-dentaire réduit les risques de maladies cardiovasculaires.', auteur: 'Journal of Periodontology' },
    { tip: "Évitez les écrans 1 heure avant de dormir pour améliorer la qualité de votre sommeil.", auteur: 'Sleep Medicine Reviews' },
    { tip: "La méditation de 10 minutes par jour réduit significativement le stress et l'anxiété.", auteur: 'Harvard Medical School' },
    { tip: "Le tabagisme augmente de 50% le risque d'infarctus — chaque cigarette évitée compte.", auteur: 'Institut National du Cancer' },
    { tip: 'Faites vérifier votre tension artérielle au moins une fois par an après 40 ans.', auteur: 'Haute Autorité de Santé' },
    { tip: 'Une alimentation riche en fibres réduit le risque de diabète de type 2 de 20 à 30%.', auteur: 'Diabetes Care Journal' },
    { tip: 'Le stress chronique affaiblit le système immunitaire — prenez soin de votre santé mentale.', auteur: 'Psychosomatic Medicine' },
    { tip: 'Exposez-vous au soleil 15 à 20 minutes par jour pour maintenir un bon niveau de vitamine D.', auteur: 'Endocrine Society' },
    { tip: 'Limitez la sédentarité : levez-vous et bougez au moins 5 minutes toutes les heures.', auteur: 'British Journal of Sports Medicine' },
    { tip: 'Une consultation médicale préventive annuelle permet de détecter tôt de nombreuses pathologies.', auteur: 'HAS France' },
    { tip: "Le rire réduit le cortisol, l'hormone du stress, et renforce le système immunitaire.", auteur: 'Psychoneuroendocrinology' },
    { tip: 'Un excès de sucre raffiné est lié à la dépression et aux troubles cognitifs.', auteur: 'Nutritional Neuroscience' },
    { tip: 'Se laver les mains correctement pendant 20 secondes réduit de 50% la transmission des virus.', auteur: 'CDC' },
    { tip: 'Consommer du poisson gras 2 fois par semaine réduit significativement les triglycérides.', auteur: 'American Heart Association' },
    { tip: "Une alimentation méditerranéenne diminue de 30% le risque d'accidents cardiovasculaires.", auteur: 'New England Journal of Medicine' },
    { tip: "Un sommeil inférieur à 6h par nuit double le risque d'attraper un rhume.", auteur: 'Sleep Journal' },
    { tip: 'La lecture régulière réduit le stress de 68% en seulement 6 minutes.', auteur: 'University of Sussex' },
    { tip: 'Les personnes qui ont des liens sociaux forts vivent en moyenne 7 ans de plus.', auteur: 'PLOS Medicine' },
    { tip: 'Faire du vélo régulièrement réduit le risque de maladies cardiovasculaires de 46%.', auteur: 'BMJ' },
    { tip: 'Le curcuma contient de la curcumine, un puissant anti-inflammatoire naturel.', auteur: 'Molecules Journal' },
    { tip: 'Manger des noix quotidiennement est associé à une réduction de 30% des maladies cardiaques.', auteur: 'NEJM' },
    { tip: 'Le chocolat noir (>70% cacao) améliore la circulation sanguine et réduit la pression artérielle.', auteur: 'Circulation Journal' },
  ];

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private sanitizer: DomSanitizer) { }

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.patientId = user.userId || user.id || user._id || '';
      this.patientNom = user.nom || '';
      this.groupeSanguin = user.groupeSanguin || '';
    }
    this.setTodayLabel();
    this.pickRandomTip();
    this.loadMedecins();
    this.loadRdvs();
    this.loadProchainDisponible();
    this.loadWeather();
    this.loadPendingRating();
  }

  ngOnDestroy() {
    if (this.popupTimerInterval) clearInterval(this.popupTimerInterval);
  }

  setTodayLabel() {
    const now = new Date();
    const jours = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    this.todayLabel = `${jours[now.getDay()]} ${now.getDate()} ${mois[now.getMonth()]} ${now.getFullYear()}`;
  }

  pickRandomTip() {
    const idx = Math.floor(Math.random() * this.healthTips.length);
    this.citationDuJour = this.healthTips[idx].tip;
    this.citationAuteur = this.healthTips[idx].auteur;
  }

  loadMedecins() {
    this.http.get<any[]>('http://localhost:8080/api/medecins').subscribe({
      next: (data) => {
        // 1. Filter active doctors
        this.medecins = data.filter(m => m.statut?.toUpperCase() === 'ACTIF');
        
        // 2. Calculate ranks based on ratingMoyen and nombreAvis
        // Sort by rating desc, then by number of reviews desc
        const sortedForRank = [...this.medecins].sort((a, b) => {
          const ratingA = a.ratingMoyen || 0;
          const ratingB = b.ratingMoyen || 0;
          if (ratingB !== ratingA) return ratingB - ratingA;
          
          const avisA = a.nombreAvis || 0;
          const avisB = b.nombreAvis || 0;
          return avisB - avisA;
        });

        // Clear previous ranks
        this.medecins.forEach(m => m.rank = null);

        // Assign top 3 ranks
        if (sortedForRank.length > 0) sortedForRank[0].rank = 1;
        if (sortedForRank.length > 1) sortedForRank[1].rank = 2;
        if (sortedForRank.length > 2) sortedForRank[2].rank = 3;

        this.filteredMedecins = this.medecins;
        const specs = new Set(this.medecins.map(m => m.specialite).filter(Boolean));
        this.allSpecialites = Array.from(specs).sort();
        this.cdr.detectChanges();
      },
      error: () => { }
    });
  }

  filterMedecins() {
    this.hasSearched = this.searchNom.trim() !== '' || this.searchLocation.trim() !== '' || this.searchSpecialite.trim() !== '';
    this.visibleDoctorsCount = 6;
    this.filteredMedecins = this.medecins.filter(m => {
      const matchNom = m.nom?.toLowerCase().includes(this.searchNom.toLowerCase()) || this.searchNom === '';
      const matchLoc = m.adresseCabinet?.toLowerCase().includes(this.searchLocation.toLowerCase()) || this.searchLocation === '';
      const matchSpec = m.specialite?.toLowerCase().includes(this.searchSpecialite.toLowerCase()) || this.searchSpecialite === '';
      return matchNom && matchLoc && matchSpec;
    });
    this.cdr.detectChanges();
  }

  onTagSearch(tag: string) {
    this.searchSpecialite = tag;
    this.showAllSpecialites = false;
    this.filterMedecins();
    setTimeout(() => {
      const el = document.querySelector('.doctors-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }

  toggleAllSpecialites() { this.showAllSpecialites = !this.showAllSpecialites; }

  clearSearch() {
    this.searchNom = '';
    this.searchLocation = '';
    this.searchSpecialite = '';
    this.hasSearched = false;
    this.visibleDoctorsCount = 6;
    this.filteredMedecins = this.medecins;
  }

  get visibleDoctors(): any[] { return this.filteredMedecins.slice(0, this.visibleDoctorsCount); }
  get hasMoreDoctors(): boolean { return this.visibleDoctorsCount < this.filteredMedecins.length; }

  loadMoreDoctors() { this.visibleDoctorsCount += 6; this.cdr.detectChanges(); }

  loadRdvs() {
    this.loading = true;
    this.http.get<any[]>(`http://localhost:8080/api/rendezvous/patient/${this.patientId}`).subscribe({
      next: (rdvs) => {
        this.rdvs = rdvs;
        this.computeStats();
        this.computeMedecinsSuggeres();
        this.resolvePopupRdv();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  loadProchainDisponible() {
    this.http.get<any[]>('http://localhost:8080/api/disponibilites/all').subscribe({
      next: (dispos) => {
        if (!dispos || dispos.length === 0) return;
        const now = new Date();
        const future = dispos.filter(d => new Date(d.date) > now)
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        if (future.length > 0) this.prochainMedecinDisponible = future[0];
        this.cdr.detectChanges();
      },
      error: () => { }
    });
  }

  /** Real-time weather via Open-Meteo (Tunis). */
  loadWeather() {
    this.weatherLoading = true;
    this.weatherError = false;
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=36.8065&longitude=10.1815&current=temperature_2m,weather_code&timezone=Africa/Tunis';
    this.http.get<{ current?: { temperature_2m?: number; weather_code?: number } }>(url).subscribe({
      next: (data) => {
        const cur = data?.current;
        if (cur != null) {
          this.meteoTemp = cur.temperature_2m ?? null;
          this.meteoConditionCode = cur.weather_code ?? null;
          this.meteoConditionLabel = this.getWeatherLabel(this.meteoConditionCode);
          this.meteoConseils = this.getWeatherConseils(this.meteoConditionCode, this.meteoTemp);
        }
        this.weatherLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.weatherLoading = false;
        this.weatherError = true;
        this.meteoConseils = ['Vérifiez la météo locale pour adapter vos activités.'];
        this.cdr.detectChanges();
      }
    });
  }

  private getWeatherLabel(code: number | null): string {
    if (code == null) return '—';
    const map: Record<number, string> = {
      0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert',
      45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine', 53: 'Bruine', 55: 'Bruine dense',
      56: 'Bruine verglaçante', 57: 'Bruine verglaçante dense', 61: 'Pluie légère', 63: 'Pluie', 65: 'Forte pluie',
      66: 'Pluie verglaçante', 67: 'Pluie verglaçante forte', 71: 'Neige légère', 73: 'Neige', 75: 'Forte neige',
      77: 'Grains de neige', 80: 'Averses légères', 81: 'Averses', 82: 'Forte averse',
      85: 'Légères chutes de neige', 86: 'Chutes de neige', 95: 'Orage', 96: 'Orage et grêle', 99: 'Orage et forte grêle'
    };
    return map[code] ?? 'Variable';
  }

  private getWeatherConseils(code: number | null, temp: number | null): string[] {
    const conseils: string[] = [];
    const t = temp ?? 20;
    if (code == null) {
      return [t >= 25 ? '💧 Hydratez-vous régulièrement.' : '🌡️ Adaptez vos vêtements à la température.'];
    }
    if (code === 0 || code === 1) {
      if (t >= 25) {
        conseils.push('☀️ Pensez à la crème solaire (SPF 30+)');
        conseils.push('💧 Hydratez-vous régulièrement');
        conseils.push('😎 Portez des lunettes de soleil');
      } else if (t >= 18) {
        conseils.push('☀️ Profitez du soleil pour la vitamine D (15–20 min)');
        conseils.push('💧 Hydratez-vous bien');
      } else {
        conseils.push('🧥 Couvrez-vous en extérieur');
        conseils.push('☀️ Exposez-vous au soleil si possible pour le moral');
      }
    } else if (code === 2 || code === 3) {
      conseils.push('🌤️ Ciel couvert : activité en intérieur ou vêtement de pluie');
      if (t < 15) conseils.push('🧥 Gardez une veste à portée de main');
      conseils.push('💧 Maintenez une bonne hydratation');
    } else if (code === 45 || code === 48) {
      conseils.push('🌫️ Brouillard : prudence en déplacement');
      conseils.push('👁️ Évitez les efforts intenses en plein air si gêne respiratoire');
    } else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      conseils.push('🌧️ Pluie : couvrez-vous et évitez de rester trempé');
      conseils.push('🦠 Séchez-vous bien pour éviter les refroidissements');
      conseils.push('💧 Continuez à vous hydrater à l\'intérieur');
    } else if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
      conseils.push('❄️ Neige : habillez-vous chaudement et prudence sur les sols glissants');
      conseils.push('🧥 Plusieurs couches pour garder la chaleur');
    } else if (code >= 95 && code <= 99) {
      conseils.push('⛈️ Orage : restez à l\'abri et évitez les zones dégagées');
      conseils.push('💧 Hydratation après l\'orage si chaleur');
    } else {
      if (t >= 25) {
        conseils.push('💧 Hydratez-vous régulièrement');
        conseils.push('☀️ Protégez-vous du soleil si vous sortez');
      } else if (t < 10) {
        conseils.push('🧥 Couvrez-vous bien');
        conseils.push('🍵 Boissons chaudes pour le confort');
      } else {
        conseils.push('💧 Hydratez-vous selon votre activité');
      }
    }
    return conseils.length ? conseils : ['💧 Hydratez-vous régulièrement.', '🌡️ Adaptez vos vêtements à la température.'];
  }

  computeStats() {
    this.stats.total = this.rdvs.length;
    this.stats.confirmes = this.rdvs.filter(r => r.statut === 'CONFIRME').length;
    this.stats.medecinsDifferents = new Set(this.rdvs.map(r => r.medecinId)).size;
  }

  computeMedecinsSuggeres() {
    const map = new Map<string, any>();
    this.rdvs.filter(r => r.statut === 'CONFIRME').forEach(r => {
      if (!map.has(r.medecinId)) {
        map.set(r.medecinId, { medecinId: r.medecinId, medecinNom: r.medecinNom, specialite: r.specialite, count: 0, lastDate: r.date });
      }
      const e = map.get(r.medecinId);
      e.count++;
      if (new Date(r.date) > new Date(e.lastDate)) e.lastDate = r.date;
    });
    this.medecinsSuggeres = Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 3);
  }

  /* Timer Popup Logic */
  resolvePopupRdv() {
    if (localStorage.getItem(`hideTimerPopup_${this.patientId}`) === 'true') {
      this.showTimerPopup = false;
      return;
    }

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

    if (future.length > 0) {
      this.nextRdvPopup = future[0];
      this.showTimerPopup = true;
      this.startPopupTimer(future[0]._dt);
    } else {
      this.showTimerPopup = false;
    }
  }

  startPopupTimer(target: Date) {
    if (this.popupTimerInterval) clearInterval(this.popupTimerInterval);
    const update = () => {
      const diff = target.getTime() - new Date().getTime();
      if (diff <= 0) {
        this.countdownDaysDisplay = '00';
        this.countdownHoursDisplay = '00';
        this.countdownMinutesDisplay = '00';
        this.countdownSecondsDisplay = '00';
        clearInterval(this.popupTimerInterval);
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
    update();
    this.popupTimerInterval = setInterval(update, 1000);
  }

  closePopup(event: Event) {
    event.stopPropagation();
    this.showTimerPopup = false;
  }

  neverShowPopupAgain(event: Event) {
    event.stopPropagation();
    localStorage.setItem(`hideTimerPopup_${this.patientId}`, 'true');
    this.showTimerPopup = false;
  }

  onPopupClick() {
    this.navigateToRdvFromPopup.emit();
  }

  calculateBMI() {
    if (!this.bmiPoids || !this.bmiTaille || this.bmiPoids <= 0 || this.bmiTaille <= 0) return;
    const tailleM = this.bmiTaille / 100;
    this.bmiResult = Math.round((this.bmiPoids / (tailleM * tailleM)) * 10) / 10;
    if (this.bmiResult < 18.5) {
      this.bmiCategory = 'Insuffisance pondérale'; this.bmiColor = '#3b82f6';
      this.bmiAdvice = 'Consultez un nutritionniste pour un suivi alimentaire adapté.';
    } else if (this.bmiResult < 25) {
      this.bmiCategory = 'Poids normal ✓'; this.bmiColor = '#22c55e';
      this.bmiAdvice = 'Excellent ! Continuez vos bonnes habitudes alimentaires et sportives.';
    } else if (this.bmiResult < 30) {
      this.bmiCategory = 'Surpoids'; this.bmiColor = '#f59e0b';
      this.bmiAdvice = 'Une activité physique régulière et une alimentation équilibrée sont recommandées.';
    } else {
      this.bmiCategory = 'Obésité'; this.bmiColor = '#ef4444';
      this.bmiAdvice = 'Consultez votre médecin pour un programme de suivi personnalisé.';
    }
    this.cdr.detectChanges();
  }

  resetBMI() { this.bmiPoids = null; this.bmiTaille = null; this.bmiResult = null; this.bmiCategory = ''; }

  getBMIBarWidth(): number {
    if (!this.bmiResult) return 0;
    return Math.min(100, Math.max(0, ((this.bmiResult - 10) / 30) * 100));
  }

  calculateTension() {
    if (!this.tensionSystolique || !this.tensionDiastolique) return;
    const s = this.tensionSystolique, d = this.tensionDiastolique;
    if (s < 90 || d < 60) {
      this.tensionResult = 'Hypotension'; this.tensionColor = '#3b82f6'; this.tensionIcon = '📉';
      this.tensionAdvice = 'Tension basse — hydratez-vous bien et évitez les changements de position brusques.';
    } else if (s <= 120 && d <= 80) {
      this.tensionResult = 'Normale ✓'; this.tensionColor = '#22c55e'; this.tensionIcon = '✅';
      this.tensionAdvice = 'Votre tension est parfaite. Continuez vos bonnes habitudes !';
    } else if (s <= 139 || d <= 89) {
      this.tensionResult = 'Pré-hypertension'; this.tensionColor = '#f59e0b'; this.tensionIcon = '⚠️';
      this.tensionAdvice = 'Réduisez le sel, le stress et consultez votre médecin pour un suivi.';
    } else {
      this.tensionResult = 'Hypertension'; this.tensionColor = '#ef4444'; this.tensionIcon = '🚨';
      this.tensionAdvice = 'Consultez votre médecin rapidement. Une tension élevée peut être dangereuse.';
    }
    this.cdr.detectChanges();
  }

  resetTension() { this.tensionSystolique = null; this.tensionDiastolique = null; this.tensionResult = ''; this.tensionAdvice = ''; }

  getInitial(nom: string): string { return (nom || 'M').charAt(0).toUpperCase(); }
  getFirstName(): string { return this.patientNom.split(' ')[0] || this.patientNom; }

  formatDateShort(date: string): string {
    if (!date) return '';
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    const d = new Date(date);
    return `${d.getDate()} ${mois[d.getMonth()]}`;
  }

  getGreeting(): string {
    const h = new Date().getHours();
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  getAvatarGradient(nom: string): string {
    const gradients = [
      'linear-gradient(135deg, #667eea, #764ba2)',
      'linear-gradient(135deg, #f093fb, #f5576c)',
      'linear-gradient(135deg, #4facfe, #00f2fe)',
      'linear-gradient(135deg, #43e97b, #38f9d7)',
      'linear-gradient(135deg, #fa709a, #fee140)',
      'linear-gradient(135deg, #a18cd1, #fbc2eb)',
      'linear-gradient(135deg, #fccb90, #d57eeb)',
      'linear-gradient(135deg, #a1c4fd, #c2e9fb)',
      'linear-gradient(135deg, #fd7043, #ff8a65)',
      'linear-gradient(135deg, #26c6da, #00acc1)',
    ];
    return gradients[(nom?.charCodeAt(0) || 0) % gradients.length];
  }

  getTagIcon(keyword: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._getRawSvg(keyword));
  }

  getSpecIcon(specialite: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._getRawSvg(specialite));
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

    // ORL — exact from original confirmed code
    if (s.includes('orl'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73" fill="none"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79" fill="none"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/><path d="M36 50 C33 53 33 62 36 66 C38 68 44 68 44 65" fill="none"/><path d="M47 86 C45 90 46 97 50 97 C54 97 56 91 54 86" fill="none"/></svg>`;

    // Urologie — untouched original
    if (s.includes('urol'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M28 43 C32 46 32 55 28 58" stroke-width="2.8"/><path d="M30 50 Q38 50 40 62 L40 78"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M72 43 C68 46 68 55 72 58" stroke-width="2.8"/><path d="M70 50 Q62 50 60 62 L60 78"/><path d="M40 78 C40 90 44 96 50 96 C56 96 60 90 60 78" fill="currentColor" fill-opacity="0.18"/></svg>`;

    // Endocrinologie — untouched original
    if (s.includes('endocrin'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42" fill="none"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72" fill="none"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72" fill="none"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;

    // Rhumatologie — SPINE (confirmed)
    if (s.includes('rhumato'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3" stroke-linecap="round"/><path d="M70 11 L80 11" stroke-width="3" stroke-linecap="round"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3" stroke-linecap="round"/><path d="M72 27 L82 27" stroke-width="3" stroke-linecap="round"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3" stroke-linecap="round"/><path d="M74 43 L84 43" stroke-width="3" stroke-linecap="round"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5" stroke-linecap="round"/><path d="M75 59.5 L87 59.5" stroke-width="3.5" stroke-linecap="round"/><line x1="12" y1="54" x2="7" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="12" y1="65" x2="7" y2="70" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="54" x2="93" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="65" x2="93" y2="70" stroke-width="2.2" stroke-linecap="round"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M27 76 L17 76" stroke-width="3" stroke-linecap="round"/><path d="M73 76 L83 76" stroke-width="3" stroke-linecap="round"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/><line x1="33" y1="17" x2="67" y2="17" stroke-width="1.2" opacity="0.4"/><line x1="31" y1="33" x2="69" y2="33" stroke-width="1.2" opacity="0.4"/><line x1="29" y1="49" x2="71" y2="49" stroke-width="1.2" opacity="0.4"/><line x1="28" y1="66" x2="72" y2="66" stroke-width="1.2" opacity="0.4"/><line x1="30" y1="82" x2="70" y2="82" stroke-width="1.2" opacity="0.4"/></svg>`;

    // Gastro — centered V2
    if (s.includes('gastro'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/><path d="M23 50 C31 47 39 49 42 56" stroke-width="2.2" opacity="0.8"/><path d="M23 64 C31 61 39 63 42 70" stroke-width="2.2" opacity="0.8"/></svg>`;

    // Pneumologie — untouched original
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
    if (s.includes('orl')) return 'spec-orl';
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

  getExpTier(years: number): { cssClass: string; label: string } {
    const y = years || 0;
    if (y >= 20) return { cssClass: 'tier-legend', label: "ans d'expérience" };
    if (y >= 15) return { cssClass: 'tier-master', label: "ans d'expérience" };
    if (y >= 10) return { cssClass: 'tier-gold', label: "ans d'expérience" };
    if (y >= 6) return { cssClass: 'tier-expert', label: "ans d'expérience" };
    if (y >= 3) return { cssClass: 'tier-confirm', label: "ans d'expérience" };
    return { cssClass: 'tier-debut', label: "ans d'expérience" };
  }

  isQuickTag(spec: string): boolean { return this.quickTags.includes(spec); }

  getExtraSpecialites(): string[] {
    return this.allSpecialites.filter(spec => {
      const s = spec.toLowerCase();
      return !(
        s.includes('cardio') || s.includes('dent') || s.includes('derm') ||
        s.includes('péd') || s.includes('ped') || s.includes('général') ||
        s.includes('general') || s.includes('neuro') || s.includes('psychi') ||
        s.includes('gynéc') || s.includes('gynec') || s.includes('orthop') ||
        s.includes('ophtalm')
      );
    });
  }

  onCardClick(medecin: any, cardEl: HTMLElement) {
    const rect = cardEl.getBoundingClientRect();
    this.lastClickedCard = cardEl;
    cardEl.style.opacity = '0';
    this.doctorSelected.emit({ doctor: medecin, rect });
  }

  restoreCard() {
    if (this.lastClickedCard) {
      this.lastClickedCard.style.opacity = '1';
      this.lastClickedCard = null;
    }
  }

  /* ─── Rating Pill Methods ─── */

  loadPendingRating() {
    if (!this.patientId) return;
    this.http.get<any[]>(`http://localhost:8080/api/ratings/pending/${this.patientId}`).subscribe({
      next: (pending) => {
        if (pending && pending.length > 0) {
          const neverShow = localStorage.getItem(`hideRatingPills_${this.patientId}`);
          if (!neverShow) {
            this.pendingRatingRdv = pending[0];
            setTimeout(() => {
              this.showRatingPill = true;
              this.cdr.detectChanges();
            }, 3500);
          }
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  dismissRatingPill(event: Event) {
    event.stopPropagation();
    this.showRatingPill = false;
    // We no longer save to localStorage here so it can reappear on refresh
  }

  neverShowRatingPillAgain(event: Event) {
    event.stopPropagation();
    localStorage.setItem(`hideRatingPills_${this.patientId}`, 'true');
    this.showRatingPill = false;
  }

  openRatingModal(event: Event) {
    event.stopPropagation();
    this.showRatingModal = true;
    this.ratingStars = 0;
    this.ratingComment = '';
    this.ratingSubmitted = false;
    this.cdr.detectChanges();
  }

  closeRatingModal() {
    this.showRatingModal = false;
    this.ratingStars = 0;
    this.ratingComment = '';
    this.ratingHoverStar = 0;
    this.cdr.detectChanges();
  }

  setRatingStar(star: number) {
    this.ratingStars = star;
  }

  setRatingHover(star: number) {
    this.ratingHoverStar = star;
  }

  clearRatingHover() {
    this.ratingHoverStar = 0;
  }

  getStarClass(star: number): string {
    const active = this.ratingHoverStar || this.ratingStars;
    return star <= active ? 'rating-star active' : 'rating-star';
  }

  submitRating() {
    if (!this.ratingStars || !this.pendingRatingRdv) return;
    this.ratingSubmitting = true;
    const payload = {
      medecinId: this.pendingRatingRdv.medecinId,
      patientId: this.patientId,
      patientNom: this.patientNom,
      stars: this.ratingStars,
      comment: this.ratingComment || null,
      anonymous: this.ratingAnonymous
    };
    this.http.post('http://localhost:8080/api/ratings', payload).subscribe({
      next: () => {
        this.ratingSubmitting = false;
        this.ratingSubmitted = true;
        setTimeout(() => {
          this.showRatingPill = false;
          this.showRatingModal = false;
          this.pendingRatingRdv = null;
          this.cdr.detectChanges();
        }, 2500);
        this.cdr.detectChanges();
      },
      error: () => {
        this.ratingSubmitting = false;
        this.cdr.detectChanges();
      }
    });
  }

  getRatingLabel(stars: number): string {
    const labels: Record<number, string> = {
      1: 'Très insatisfait',
      2: 'Insatisfait',
      3: 'Correct',
      4: 'Satisfait',
      5: 'Excellent !'
    };
    return labels[stars] || 'Sélectionnez une note';
  }

  getSpecColorForPill(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio'))   return '#ff6b6b';
    if (s.includes('dent'))     return '#4facfe';
    if (s.includes('derm'))     return '#ff8c42';
    if (s.includes('péd') || s.includes('ped')) return '#ffca28';
    if (s.includes('général') || s.includes('general')) return '#43e97b';
    if (s.includes('gynéc') || s.includes('gynec')) return '#f06292';
    if (s.includes('neuro'))    return '#7c4dff';
    if (s.includes('ophtalm'))  return '#ce93d8';
    if (s.includes('orthop'))   return '#26c6da';
    if (s.includes('psychi'))   return '#90a4ae';
    if (s.includes('gastro'))   return '#ff8a65';
    if (s.includes('pneumo'))   return '#80deea';
    if (s.includes('orl'))      return '#ffd54f';
    if (s.includes('urol'))     return '#42a5f5';
    return '#667eea';
  }

  getHeroGradientForPill(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio'))   return 'linear-gradient(145deg, #ff6b6b, #c0392b)';
    if (s.includes('dent'))     return 'linear-gradient(145deg, #4facfe, #00c6fb)';
    if (s.includes('derm'))     return 'linear-gradient(145deg, #ff8c42, #c94b0a)';
    if (s.includes('péd') || s.includes('ped')) return 'linear-gradient(145deg, #ffca28, #ff8f00)';
    if (s.includes('général') || s.includes('general')) return 'linear-gradient(145deg, #43e97b, #0ba360)';
    if (s.includes('gynéc') || s.includes('gynec')) return 'linear-gradient(145deg, #f06292, #ad1457)';
    if (s.includes('neuro'))    return 'linear-gradient(145deg, #7c4dff, #311b92)';
    if (s.includes('ophtalm'))  return 'linear-gradient(145deg, #ce93d8, #7b1fa2)';
    if (s.includes('orthop'))   return 'linear-gradient(145deg, #26c6da, #00695c)';
    if (s.includes('gastro'))   return 'linear-gradient(145deg, #ff8a65, #bf360c)';
    return 'linear-gradient(145deg, #667eea, #764ba2)';
  }
}