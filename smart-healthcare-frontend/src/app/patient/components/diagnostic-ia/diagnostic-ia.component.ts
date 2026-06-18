import { Component, OnInit, OnDestroy, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { environment } from '../../../../environments/environment';

interface Message {
  from: 'bot' | 'user';
  text: string;
  time: string;
  isResult?: boolean;
  resultData?: DiagnosisResult;
}
interface QuickReply   { label: string; value: string; }
interface FlowOption   { label: string; symptoms: string[]; }
interface FlowQuestion { q: string; options: FlowOption[]; }
interface Flow         { name: string; initialSymptoms: string[]; questions: FlowQuestion[]; }
interface DiagnosisResult {
  disease: string;
  disease_description?: string;
  confidence: number;
  confidence_gap?: number;
  needs_clarification?: boolean;
  specialist: string;
  symptoms_received: string[];
  likely_candidates?: LikelyCandidate[];
  follow_up_questions?: FollowUpQuestion[];
  mismatch_questions?: FollowUpQuestion[];
}
interface LikelyCandidate { disease: string; confidence: number; }
interface FollowUpQuestion { symptom: string; question: string; score?: number; mode?: 'explore' | 'confirm'; }
interface ChatState {
  step: string;
  collectedSymptoms: string[];
  currentFlow: string | null;
  flowStep: number;
  duration: string | null;
  severity: string | null;
}

interface PersistedDiagnosticState {
  messages: Message[];
  quickReplies: QuickReply[];
  userInput: string;
  chatStarted: boolean;
  state: ChatState;
  recommendedDoctors: any[];
  activeResult: DiagnosisResult | null;
  isResultPanelOpen: boolean;
}

interface FrenchPredictResponse {
  disease: string | null;
  disease_description?: string;
  confidence: number;
  confidence_gap?: number;
  needs_clarification?: boolean;
  specialist: string | null;
  detected_symptoms: string[];
  likely_candidates?: LikelyCandidate[];
  follow_up_questions?: FollowUpQuestion[];
  mismatch_questions?: FollowUpQuestion[];
  message?: string;
}

@Component({
  selector: 'app-diagnostic-ia',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './diagnostic-ia.component.html',
  styleUrls: ['./diagnostic-ia.component.css']
})
export class DiagnosticIaComponent implements OnInit, OnDestroy {

  private readonly STORAGE_KEY = 'diagnoSense.chatState.v1';

  readonly API_BASE = environment.aiUrl;
  readonly SPRING_BASE = environment.apiUrl;

  @Output() navigateToRdv = new EventEmitter<any>();

  messages:           Message[]    = [];
  quickReplies:       QuickReply[] = [];
  userInput           = '';
  isTyping            = false;
  chatStarted         = false;
  apiOnline           = false;
  apiSymptomCount     = 0;
  recommendedDoctors: any[]        = [];
  doctorsLoading      = false;
  isResultPanelOpen   = false;
  activeResult: DiagnosisResult | null = null;
  isRefinementMode    = false;
  textFollowupQueue: FollowUpQuestion[] = [];
  currentTextFollowup: FollowUpQuestion | null = null;
  pendingFollowupQuestion: FollowUpQuestion | null = null;
  followupConsentGranted = false;
  followupMode: 'none' | 'text' | 'diagnosis' = 'none';
  diagnosisOptimizationRound = 0;
  readonly MAX_DIAGNOSIS_OPT_ROUNDS = 5;
  readonly TARGET_DIAGNOSIS_CONFIDENCE = 75;
  readonly MIN_DIAGNOSIS_OPT_ROUNDS = 2;
  isDiseaseDescriptionExpanded = false;
  private panelOpenLockUntil = 0;

  private readonly flowChoices: Array<{ flowKey: string; label: string; icon: string }> = [
    { flowKey: 'fievre',      label: 'Fièvre / Général',      icon: '🌡️' },
    { flowKey: 'tete',        label: 'Tête / Maux de tête',   icon: '🧠' },
    { flowKey: 'neurologique',label: 'Neurologie / Système nerveux', icon: '🧠' },
    { flowKey: 'respiratoire',label: 'Toux / Respiration',    icon: '🫁' },
    { flowKey: 'cardiaque',   label: 'Poitrine / Cœur',       icon: '❤️' },
    { flowKey: 'digestif',    label: 'Ventre / Digestion',    icon: '🤢' },
    { flowKey: 'articulaire', label: 'Articulations / Dos',   icon: '🦴' },
    { flowKey: 'urinaire',    label: 'Urinaire',              icon: '🔬' },
    { flowKey: 'peau',        label: 'Peau',                  icon: '🩹' },
    { flowKey: 'endocrinien', label: 'Fatigue / Métabolisme', icon: '⚗️' }
  ];

  private readonly specialistLabelMap: Record<string, string> = {
    'Médecine Générale': 'Médecine générale',
    'Cardiologie': 'Cardiologie',
    'Dermatologie': 'Dermatologie',
    'Neurologie': 'Neurologie',
    'Gastro-entérologie': 'Gastro-entérologie',
    'Pneumologie': 'Pneumologie',
    'Endocrinologie': 'Endocrinologie',
    'Rhumatologie': 'Rhumatologie',
    'ORL': 'ORL',
    'Urologie': 'Urologie'
  };

  private readonly diseaseLabelMap: Record<string, string> = {
    'Common Cold': 'Rhume',
    'Dengue': 'Dengue',
    'Typhoid': 'Fièvre typhoïde',
    'Malaria': 'Paludisme',
    'Allergy': 'Allergie',
    'Drug Reaction': 'Réaction médicamenteuse',
    'AIDS': 'SIDA',
    'Chicken pox': 'Varicelle',
    'Heart attack': 'Crise cardiaque',
    'Hypertension ': 'Hypertension',
    'Varicose veins': 'Varices',
    'Acne': 'Acné',
    'Psoriasis': 'Psoriasis',
    'Impetigo': 'Impétigo',
    'Fungal infection': 'Infection fongique',
    'Migraine': 'Migraine',
    'Paralysis (brain hemorrhage)': 'Paralysie (hémorragie cérébrale)',
    'Hepatitis A': 'Hépatite A',
    'Hepatitis B': 'Hépatite B',
    'Hepatitis C': 'Hépatite C',
    'Hepatitis D': 'Hépatite D',
    'Hepatitis E': 'Hépatite E',
    'Alcoholic hepatitis': 'Hépatite alcoolique',
    'Jaundice': 'Jaunisse',
    'Gastroenteritis': 'Gastro-entérite',
    'GERD': 'RGO',
    'Chronic cholestasis': 'Cholestase chronique',
    'Peptic ulcer diseae': 'Ulcère gastroduodénal',
    'Dimorphic hemmorhoids(piles)': 'Hémorroïdes',
    'Bronchial Asthma': 'Asthme bronchique',
    'Tuberculosis': 'Tuberculose',
    'Pneumonia': 'Pneumonie',
    'Diabetes ': 'Diabète',
    'Hypothyroidism': 'Hypothyroïdie',
    'Hyperthyroidism': 'Hyperthyroïdie',
    'Hypoglycemia': 'Hypoglycémie',
    'Arthritis': 'Arthrite',
    'Osteoarthritis': 'Arthrose',
    'Cervical spondylosis': 'Spondylose cervicale',
    'Paroymsal Positional Vertigo': 'Vertige positionnel paroxystique',
    'Urinary tract infection': 'Infection urinaire'
  };

  private readonly symptomLabelMap: Record<string, string> = {
    high_fever: 'forte fievre',
    mild_fever: 'fievre legere',
    fever: 'fievre',
    chills: 'frissons',
    sweating: 'sueurs',
    headache: 'mal de tete',
    dizziness: 'vertiges',
    loss_of_balance: 'perte d\'equilibre',
    stiff_neck: 'raideur de la nuque',
    neck_pain: 'douleur a la nuque',
    blurred_and_distorted_vision: 'vision floue',
    visual_disturbances: 'troubles visuels',
    redness_of_eyes: 'yeux rouges',
    watering_from_eyes: 'larmoiements',
    restlessness: 'agitation / anxiete',
    irritability: 'irritabilite',
    depression: 'deprime',
      anxiety: 'anxiete',
      lethargy: 'lethargie',
    fatigue: 'fatigue',
    malaise: 'malaise',
    weakness_in_limbs: 'faiblesse des membres',
    cough: 'toux',
    phlegm: 'toux grasse',
    mucoid_sputum: 'crachats',
    blood_in_sputum: 'sang dans les crachats',
    breathlessness: 'essoufflement',
    runny_nose: 'nez qui coule',
    congestion: 'nez bouche',
    continuous_sneezing: 'eternuements',
    throat_irritation: 'irritation de gorge',
    chest_pain: 'douleur thoracique',
    palpitations: 'palpitations',
    fast_heart_rate: 'rythme cardiaque rapide',
    nausea: 'nausees',
    vomiting: 'vomissements',
    abdominal_pain: 'douleur abdominale',
    cramps: 'crampes',
      bruising: 'bleus / ecchymoses',
    diarrhoea: 'diarrhee',
    constipation: 'constipation',
    acidity: 'brulures d\'estomac',
    distention_of_abdomen: 'ballonnement abdominal',
    passage_of_gases: 'gaz',
    loss_of_appetite: 'perte d\'appetit',
    bloody_stool: 'sang dans les selles',
    yellowing_of_eyes: 'jaunissement des yeux',
    yellowish_skin: 'peau jaunatre',
    muscle_pain: 'douleurs musculaires',
    joint_pain: 'douleurs articulaires',
    knee_pain: 'douleur au genou',
    hip_joint_pain: 'douleur a la hanche',
    back_pain: 'douleur du dos',
    painful_walking: 'marche douloureuse',
    swelling_joints: 'articulations enflees',
    burning_micturition: 'brulure en urinant',
    polyuria: 'urines frequentes',
    frequency_of_urination: 'envie frequente d\'uriner',
    dark_urine: 'urines foncees',
    cloudy_urine: 'urines troubles',
    foul_smell_of_urine: 'mauvaise odeur des urines',
    bladder_discomfort: 'gene de la vessie',
    itching: 'demangeaisons',
    skin_rash: 'eruption cutanee',
    red_spots_over_body: 'taches rouges',
    pus_filled_pimples: 'pustules',
    blister: 'ampoules',
    skin_peeling: 'peau qui pele',
    brittle_nails: 'ongles cassants',
    inflammatory_nails: 'ongles enflammes',
    swollen_lymph_nodes: 'ganglions enfles',
      swelled_lymph_nodes: 'ganglions enfles',
    dischromic_patches: 'taches depigmentees',
    excessive_hunger: 'soif / faim excessive',
    dehydration: 'deshydratation',
    'toxic_look_(typhos)': 'aspect toxique / regard vitreux',
    belly_pain: 'douleur au ventre',
    altered_sensorium: 'confusion',
    receiving_blood_transfusion: 'transfusion sanguine recente',
    receiving_unsterile_injections: 'injection non sterile recente',
    indigestion: 'indigestion',
    lack_of_concentration: 'manque de concentration',
    weakness_of_one_body_side: 'faiblesse d\'un cote du corps',
    loss_of_smell: 'perte d\'odorat',
    slurred_speech: 'elocution difficile',
    rusty_sputum: 'crachats rouilles',
    patches_in_throat: 'plaques dans la gorge',
    sinus_pressure: 'pression sinusale',
    prominent_veins_on_calf: 'veines saillantes au mollet',
    swollen_blood_vessels: 'vaisseaux sanguins gonfles',
    puffy_face_and_eyes: 'visage et yeux bouffis',
    enlarged_thyroid: 'thyroide gonflee',
      swollen_legs: 'jambes gonflees',
      drying_and_tingling_lips: 'fourmillements des levres',
    swollen_extremeties: 'extremites gonflees',
    stomach_bleeding: 'saignement gastrique',
    history_of_alcohol_consumption: 'une consommation reguliere d\'alcool',
    fluid_overload: 'de la retention d\'eau',
    'fluid_overload.1': 'de la retention d\'eau',
    swelling_of_stomach: 'le ventre gonfle',
    acute_liver_failure: 'insuffisance hepatique aigue',
    internal_itching: 'demangeaisons internes',
    movement_stiffness: 'raideur des mouvements',
    spinning_movements: 'vertiges rotatoires',
    unsteadiness: 'instabilite',
    muscle_weakness: 'faiblesse musculaire',
    pain_during_bowel_movements: 'douleur pendant les selles',
    pain_in_anal_region: 'douleur anale',
    irritation_in_anus: 'irritation anale',
    'spotting_ urination': 'saignement urinaire anormal',
    irregular_sugar_level: 'glycemie irreguliere',
    nodal_skin_eruptions: 'nodules cutanes',
    silver_like_dusting: 'plaques argentees',
    small_dents_in_nails: 'petites cavites dans les ongles',
    red_sore_around_nose: 'rougeurs autour du nez',
    yellow_crust_ooze: 'croutes jaunes suintantes',
    scurring: 'cicatrices',
    blackheads: 'points noirs',
    family_history: 'antecedents familiaux',
    increased_appetite: 'appetit augmente',
    abnormal_menstruation: 'troubles menstruels',
    mood_swings: 'sautes d\'humeur',
    weight_gain: 'prise de poids',
    obesity: 'prise de poids',
    weight_loss: 'perte de poids',
    cold_hands_and_feets: 'mains/pieds froids',
    muscle_wasting: 'fonte musculaire',
    continuous_feel_of_urine: 'envie constante d\'uriner'
  };

  state: ChatState = {
    step: 'welcome', collectedSymptoms: [],
    currentFlow: null, flowStep: 0,
    duration: null, severity: null
  };

  readonly flows: Record<string, Flow> = {
    fievre: { name: 'Fièvre / Général', initialSymptoms: [], questions: [
      { q: "Quelle est l'intensité de votre fièvre ?", options: [
        { label: 'Légère (37-38°C)',  symptoms: ['mild_fever'] },
        { label: 'Modérée (38-39°C)', symptoms: ['fever'] },
        { label: 'Élevée (39°C+)',    symptoms: ['high_fever'] }]},
      { q: "Avez-vous des frissons ou des sueurs ?", options: [
        { label: 'Frissons intenses',  symptoms: ['chills'] },
        { label: 'Sueurs abondantes',  symptoms: ['sweating'] },
        { label: 'Les deux',           symptoms: ['chills','sweating'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Douleurs musculaires ou articulaires ?", options: [
        { label: 'Douleurs musculaires',  symptoms: ['muscle_pain'] },
        { label: 'Douleurs articulaires', symptoms: ['joint_pain'] },
        { label: 'Les deux',              symptoms: ['muscle_pain','joint_pain'] },
        { label: 'Non',                   symptoms: [] }]},
      { q: "Avez-vous de la fatigue ?", options: [
        { label: 'Fatigue intense', symptoms: ['fatigue','malaise'] },
        { label: 'Légère fatigue',  symptoms: ['fatigue'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Nausées ou vomissements ?", options: [
        { label: 'Nausées seulement', symptoms: ['nausea'] },
        { label: 'Vomissements',      symptoms: ['vomiting','nausea'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Avez-vous des maux de tête ?", options: [
        { label: 'Oui, intenses', symptoms: ['headache'] },
        { label: 'Oui, légers',   symptoms: ['headache'] },
        { label: 'Non',           symptoms: [] }]},
      { q: "Déshydratation ou bouche sèche ?", options: [
        { label: 'Oui, forte déshydratation', symptoms: ['dehydration'] },
        { label: 'Légère sécheresse',         symptoms: ['dehydration'] },
        { label: 'Non',                       symptoms: [] }]},
      { q: "Apparence toxique / regard vitreux ?", options: [
        { label: 'Oui',  symptoms: ['toxic_look_(typhos)','altered_sensorium'] },
        { label: 'Non',  symptoms: [] }]},
      { q: "Éruption cutanée ou taches ?", options: [
        { label: 'Oui, taches rouges', symptoms: ['skin_rash','red_spots_over_body'] },
        { label: 'Oui, autres',        symptoms: ['skin_rash'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Douleur du ventre ?", options: [
        { label: 'Oui, douleur du ventre', symptoms: ['belly_pain','abdominal_pain'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Perte d'appétit ou de poids ?", options: [
        { label: "Perte d'appétit", symptoms: ['loss_of_appetite'] },
        { label: 'Perte de poids',  symptoms: ['weight_loss'] },
        { label: 'Les deux',        symptoms: ['loss_of_appetite','weight_loss'] },
        { label: 'Faim excessive',  symptoms: ['excessive_hunger'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Transfusion sanguine ou injection récente ?", options: [
        { label: 'Transfusion sanguine',     symptoms: ['receiving_blood_transfusion'] },
        { label: 'Injection non stérile',    symptoms: ['receiving_unsterile_injections'] },
        { label: 'Non',             symptoms: [] }]}
    ]},
    tete: { name: 'Tête / Neurologie', initialSymptoms: [], questions: [
      { q: "Où se situe la douleur ?", options: [
        { label: 'Tout le crâne',    symptoms: ['headache'] },
        { label: 'Un seul côté',     symptoms: ['headache'] },
        { label: 'Nuque / derrière', symptoms: ['headache','neck_pain'] },
        { label: 'Front / yeux',     symptoms: ['headache'] }]},
      { q: "Vertiges ou perte d'équilibre ?", options: [
        { label: 'Vertiges fréquents',    symptoms: ['dizziness','loss_of_balance'] },
        { label: 'Vertiges occasionnels', symptoms: ['dizziness'] },
        { label: 'Non',                   symptoms: [] }]},
      { q: "Nausées ou vomissements ?", options: [
        { label: 'Nausées et vomissements', symptoms: ['nausea','vomiting'] },
        { label: 'Nausées seulement',       symptoms: ['nausea'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Sensibilité à la lumière / bruit ?", options: [
        { label: 'Lumière et bruit',  symptoms: ['visual_disturbances'] },
        { label: 'Lumière seulement', symptoms: ['visual_disturbances'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Troubles de la vision ?", options: [
        { label: 'Vision floue',    symptoms: ['blurred_and_distorted_vision'] },
        { label: 'Points lumineux / vision deformee', symptoms: ['visual_disturbances'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Faiblesse d'un seul côté du corps ?", options: [
        { label: 'Oui, bras/jambe d\'un côté', symptoms: ['weakness_of_one_body_side'] },
        { label: 'Non',                         symptoms: [] }]},
      { q: "Confusion ou troubles de la conscience ?", options: [
        { label: 'Oui, confusion', symptoms: ['altered_sensorium'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Perte d'odorat ou élocution difficile ?", options: [
        { label: 'Perte d\'odorat',    symptoms: ['loss_of_smell'] },
        { label: 'Parole difficile',   symptoms: ['slurred_speech'] },
        { label: 'Les deux',           symptoms: ['loss_of_smell','slurred_speech'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Difficultés de concentration ?", options: [
        { label: 'Oui, manque de concentration', symptoms: ['lack_of_concentration'] },
        { label: 'Non',                           symptoms: [] }]},
      { q: "Brûlures d'estomac ou indigestion ?", options: [
        { label: 'Brûlures et indigestion', symptoms: ['acidity','indigestion'] },
        { label: 'Brûlures seulement',      symptoms: ['acidity'] },
        { label: 'Indigestion seulement',   symptoms: ['indigestion'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Faim excessive ?", options: [
        { label: 'Oui, faim excessive', symptoms: ['excessive_hunger'] },
        { label: 'Non',                 symptoms: [] }]},
      { q: "Fièvre avec le mal de tête ?", options: [
        { label: 'Oui, forte fièvre', symptoms: ['high_fever'] },
        { label: 'Oui, légère',       symptoms: ['mild_fever'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Raideur de la nuque ?", options: [
        { label: 'Oui, raideur importante', symptoms: ['stiff_neck','neck_pain'] },
        { label: 'Légère gêne',             symptoms: ['neck_pain'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Anxiété, dépression ou irritabilité ?", options: [
        { label: 'Anxiété et irritabilité', symptoms: ['restlessness','irritability'] },
        { label: 'Dépression',              symptoms: ['depression'] },
        { label: 'Non',                     symptoms: [] }]}
    ]},
    neurologique: { name: 'Neurologie / Système nerveux', initialSymptoms: [], questions: [
      { q: "Faiblesse d'un seul côté du corps ?", options: [
        { label: 'Oui, côté gauche',  symptoms: ['weakness_of_one_body_side'] },
        { label: 'Oui, côté droit',   symptoms: ['weakness_of_one_body_side'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Perte d'équilibre ou instabilité ?", options: [
        { label: 'Chutes fréquentes',      symptoms: ['unsteadiness','loss_of_balance'] },
        { label: 'Instabilité légère',     symptoms: ['loss_of_balance'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Élocution difficile ou confusion ?", options: [
        { label: 'Parole difficile',   symptoms: ['slurred_speech'] },
        { label: 'Confusion mentale',  symptoms: ['altered_sensorium'] },
        { label: 'Les deux',           symptoms: ['slurred_speech','altered_sensorium'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Perte de sensibilité ou engourdissement ?", options: [
        { label: 'Oui, engourdissement', symptoms: ['weakness_of_one_body_side'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Sensations de rotation intense ?", options: [
        { label: 'Oui, vertiges rotatoires', symptoms: ['spinning_movements','loss_of_balance'] },
        { label: 'Non',                      symptoms: [] }]}
    ]},
    respiratoire: { name: 'Respiratoire / Pneumologie', initialSymptoms: [], questions: [
      { q: "Comment est votre toux ?", options: [
        { label: 'Toux sèche',                symptoms: ['cough'] },
        { label: 'Toux grasse avec crachats', symptoms: ['cough','phlegm','mucoid_sputum'] },
        { label: 'Toux avec sang',            symptoms: ['cough','blood_in_sputum'] },
        { label: 'Pas de toux',               symptoms: [] }]},
      { q: "Difficultés à respirer ?", options: [
        { label: 'Essoufflement au repos',   symptoms: ['breathlessness'] },
        { label: "Essoufflement à l'effort", symptoms: ['breathlessness'] },
        { label: 'Sifflement respiratoire',  symptoms: ['breathlessness'] },
        { label: 'Non',                      symptoms: [] }]},
      { q: "Avez-vous de la fièvre ?", options: [
        { label: 'Forte fièvre (39°C+)', symptoms: ['high_fever'] },
        { label: 'Fièvre modérée',       symptoms: ['fever'] },
        { label: 'Légère fièvre',        symptoms: ['mild_fever'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Crachats rouillés ou sanglants ?", options: [
        { label: 'Crachats rouillés',  symptoms: ['rusty_sputum'] },
        { label: 'Sang dans crachats', symptoms: ['blood_in_sputum'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Douleurs à la poitrine ?", options: [
        { label: 'Oui, douleur intense', symptoms: ['chest_pain'] },
        { label: 'Oui, légère gêne',     symptoms: ['chest_pain'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Pression sinusale ou perte d'odorat ?", options: [
        { label: 'Pression sinusale',  symptoms: ['sinus_pressure'] },
        { label: 'Perte d\'odorat',    symptoms: ['loss_of_smell'] },
        { label: 'Les deux',           symptoms: ['sinus_pressure','loss_of_smell'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Plaques ou irritation dans la gorge ?", options: [
        { label: 'Plaques blanches',       symptoms: ['patches_in_throat'] },
        { label: 'Gorge irritée',          symptoms: ['throat_irritation'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Sueurs nocturnes ou frissons ?", options: [
        { label: 'Sueurs nocturnes', symptoms: ['sweating'] },
        { label: 'Frissons',         symptoms: ['chills'] },
        { label: 'Les deux',         symptoms: ['sweating','chills'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Perte de poids récente ?", options: [
        { label: 'Oui, perte importante', symptoms: ['weight_loss'] },
        { label: 'Légère perte',          symptoms: ['weight_loss'] },
        { label: 'Non',                   symptoms: [] }]},
      { q: "Avez-vous de la fatigue ?", options: [
        { label: 'Fatigue intense', symptoms: ['fatigue','malaise'] },
        { label: 'Légère fatigue',  symptoms: ['fatigue'] },
        { label: 'Non',             symptoms: [] }]}
      ,{ q: "Vomissements ?", options: [
        { label: 'Oui', symptoms: ['vomiting'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Perte d'appétit ?", options: [
        { label: 'Oui', symptoms: ['loss_of_appetite'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Yeux jaunes ?", options: [
        { label: 'Oui', symptoms: ['yellowing_of_eyes'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Ganglions gonflés ?", options: [
        { label: 'Oui', symptoms: ['swelled_lymph_nodes'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Rythme cardiaque rapide ?", options: [
        { label: 'Oui', symptoms: ['fast_heart_rate'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Antécédents familiaux d'asthme ?", options: [
        { label: 'Oui', symptoms: ['family_history'] },
        { label: 'Non', symptoms: [] }]}
    ]},
    cardiaque: { name: 'Cardiaque / Cardiologie', initialSymptoms: [], questions: [
      { q: "Comment décrivez-vous la douleur ?", options: [
        { label: 'Douleur écrasante / oppression', symptoms: ['chest_pain'] },
        { label: 'Douleur qui irradie au bras',    symptoms: ['chest_pain'] },
        { label: 'Brûlure',                        symptoms: ['chest_pain','acidity'] },
        { label: 'Gêne légère',                    symptoms: ['chest_pain'] }]},
      { q: "Palpitations ou rythme irrégulier ?", options: [
        { label: 'Palpitations fréquentes', symptoms: ['palpitations'] },
        { label: 'Parfois',                 symptoms: ['palpitations'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Essoufflement ?", options: [
        { label: 'Au repos',    symptoms: ['breathlessness'] },
        { label: "À l'effort", symptoms: ['breathlessness'] },
        { label: 'Non',        symptoms: [] }]},
      { q: "Avez-vous des maux de tête ?", options: [
        { label: 'Oui, fréquents', symptoms: ['headache'] },
        { label: 'Oui, parfois',   symptoms: ['headache'] },
        { label: 'Non',            symptoms: [] }]},
      { q: "Difficultés de concentration ?", options: [
        { label: 'Oui, souvent', symptoms: ['lack_of_concentration'] },
        { label: 'Parfois',      symptoms: ['lack_of_concentration'] },
        { label: 'Non',          symptoms: [] }]},
      { q: "Nausées ou vomissements ?", options: [
        { label: 'Nausées seulement', symptoms: ['nausea'] },
        { label: 'Vomissements',      symptoms: ['vomiting','nausea'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Transpiration excessive ?", options: [
        { label: 'Oui', symptoms: ['sweating'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Crampes ou bleus sur les jambes ?", options: [
        { label: 'Crampes',          symptoms: ['cramps'] },
        { label: 'Bleus / ecchymoses', symptoms: ['bruising'] },
        { label: 'Les deux',         symptoms: ['cramps','bruising'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Surpoids ou prise de poids importante ?", options: [
        { label: 'Oui', symptoms: ['obesity'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Gonflements aux jambes ou chevilles ?", options: [
        { label: 'Oui, importants', symptoms: ['swelling_joints','swollen_legs'] },
        { label: 'Légère enflure',  symptoms: ['swelling_joints','swollen_legs'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Vertiges ou évanouissements ?", options: [
        { label: 'Évanouissement',     symptoms: ['loss_of_balance','dizziness'] },
        { label: 'Vertiges fréquents', symptoms: ['dizziness'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Veines saillantes sur les mollets ?", options: [
        { label: 'Oui, veines visibles', symptoms: ['prominent_veins_on_calf','swollen_blood_vessels'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Visage ou yeux bouffis ?", options: [
        { label: 'Oui, visage gonflé', symptoms: ['puffy_face_and_eyes'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Extrémités gonflées (mains/pieds) ?", options: [
        { label: 'Oui', symptoms: ['swollen_extremeties'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Cou gonflé / thyroïde augmentée ?", options: [
        { label: 'Oui', symptoms: ['enlarged_thyroid'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Fatigue intense ?", options: [
        { label: 'Oui, épuisement total', symptoms: ['fatigue','weakness_in_limbs'] },
        { label: 'Légère fatigue',        symptoms: ['fatigue'] },
        { label: 'Non',                   symptoms: [] }]}
    ]},
    digestif: { name: 'Digestif / Gastro-entérologie', initialSymptoms: [], questions: [
      { q: "Symptôme digestif principal ?", options: [
        { label: 'Douleur abdominale',     symptoms: ['abdominal_pain'] },
        { label: 'Nausées / vomissements', symptoms: ['nausea','vomiting'] },
        { label: 'Diarrhée',               symptoms: ['diarrhoea'] },
        { label: "Brûlures d'estomac",     symptoms: ['acidity'] },
        { label: 'Douleurs rectales / anales', symptoms: ['pain_in_anal_region','pain_during_bowel_movements','irritation_in_anus'] }]},
      { q: "Nausées ou vomissements ?", options: [
        { label: 'Nausées et vomissements', symptoms: ['nausea','vomiting'] },
        { label: 'Nausées seulement',       symptoms: ['nausea'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Indigestion fréquente ?", options: [
        { label: 'Oui, souvent', symptoms: ['indigestion'] },
        { label: 'Non',          symptoms: [] }]},
      { q: "Diarrhée ou constipation ?", options: [
        { label: 'Diarrhée fréquente',  symptoms: ['diarrhoea'] },
        { label: 'Constipation',        symptoms: ['constipation'] },
        { label: 'Alternance des deux', symptoms: ['diarrhoea','constipation'] },
        { label: 'Non',                 symptoms: [] }]},
      { q: "Saignement gastrique ou ventre très distendu ?", options: [
        { label: 'Saignement gastrique',   symptoms: ['stomach_bleeding'] },
        { label: 'Abdomen très distendu',  symptoms: ['distention_of_abdomen','fluid_overload'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Sang dans les selles ?", options: [
        { label: 'Oui, sang visible',  symptoms: ['bloody_stool'] },
        { label: 'Oui, selles noires', symptoms: ['bloody_stool'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Constipation chronique ?", options: [
        { label: 'Oui, constipation fréquente', symptoms: ['constipation'] },
        { label: 'Non',                         symptoms: [] }
      ]},
      { q: "Douleurs ou irritations anales ?", options: [
        { label: 'Douleur pendant les selles',      symptoms: ['pain_during_bowel_movements', 'pain_in_anal_region'] },
        { label: 'Irritation / démangeaison anale', symptoms: ['irritation_in_anus'] },
        { label: 'Les deux',                        symptoms: ['pain_during_bowel_movements', 'pain_in_anal_region', 'irritation_in_anus'] },
        { label: 'Non',                             symptoms: [] }
      ]},
      { q: "Ventre gonflé ou gaz ?", options: [
        { label: 'Ventre très gonflé', symptoms: ['distention_of_abdomen','passage_of_gases'] },
        { label: 'Gaz seulement',      symptoms: ['passage_of_gases'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Perte d'appétit ou de poids ?", options: [
        { label: "Perte d'appétit", symptoms: ['loss_of_appetite'] },
        { label: 'Perte de poids',  symptoms: ['weight_loss'] },
        { label: 'Les deux',        symptoms: ['loss_of_appetite','weight_loss'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Jaunissement peau ou yeux ?", options: [
        { label: 'Oui, peau jaune',  symptoms: ['yellowish_skin','yellowing_of_eyes'] },
        { label: 'Oui, yeux jaunes', symptoms: ['yellowing_of_eyes'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Consommation d'alcool régulière ?", options: [
        { label: 'Oui, régulièrement', symptoms: ['history_of_alcohol_consumption'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Démangeaisons internes ou jaunisse sévère ?", options: [
        { label: 'Démangeaisons internes', symptoms: ['internal_itching'] },
        { label: 'Insuffisance hépatique', symptoms: ['acute_liver_failure'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Avez-vous de la fièvre ?", options: [
        { label: 'Oui, forte fièvre', symptoms: ['high_fever'] },
        { label: 'Oui, légère',       symptoms: ['mild_fever'] },
        { label: 'Non',               symptoms: [] }]}
    ]},
    articulaire: { name: 'Articulaire / Rhumatologie', initialSymptoms: [], questions: [
      { q: "Articulations affectées ?", options: [
        { label: 'Genoux',                  symptoms: ['joint_pain','knee_pain'] },
        { label: 'Mains / poignets',        symptoms: ['joint_pain'] },
        { label: 'Dos / colonne',           symptoms: ['back_pain','joint_pain'] },
        { label: 'Plusieurs articulations', symptoms: ['joint_pain'] }]},
      { q: "Douleur à la hanche ?", options: [
        { label: 'Oui, hanche douloureuse', symptoms: ['hip_joint_pain'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Douleur au cou ?", options: [
        { label: 'Oui, douleur cervicale', symptoms: ['neck_pain'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Gonflements des articulations ?", options: [
        { label: 'Gonflement important', symptoms: ['swelling_joints','painful_walking'] },
        { label: 'Légère enflure',       symptoms: ['swelling_joints'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Raideur le matin ?", options: [
        { label: 'Oui, raideur prolongée', symptoms: ['stiff_neck'] },
        { label: 'Légère raideur',         symptoms: ['stiff_neck'] },
        { label: 'Non',                    symptoms: [] }]},
      { q: "Raideur des mouvements en général ?", options: [
        { label: 'Oui, mouvements rigides', symptoms: ['movement_stiffness','stiff_neck'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Fièvre avec les douleurs ?", options: [
        { label: 'Oui, forte fièvre', symptoms: ['high_fever'] },
        { label: 'Légère fièvre',     symptoms: ['mild_fever'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Douleurs musculaires ?", options: [
        { label: 'Oui, importantes', symptoms: ['muscle_pain','muscle_wasting'] },
        { label: 'Légères douleurs', symptoms: ['muscle_pain'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Faiblesse musculaire ?", options: [
        { label: 'Oui, faiblesse importante', symptoms: ['muscle_weakness'] },
        { label: 'Non',                       symptoms: [] }]},
      { q: "Faiblesse des membres ou vertiges ?", options: [
        { label: 'Faiblesse des membres', symptoms: ['weakness_in_limbs'] },
        { label: 'Vertiges',              symptoms: ['dizziness'] },
        { label: 'Les deux',              symptoms: ['weakness_in_limbs','dizziness'] },
        { label: 'Non',                   symptoms: [] }]},
      { q: "Difficultés à marcher ?", options: [
        { label: 'Oui, grande difficulté', symptoms: ['painful_walking'] },
        { label: 'Légère gêne',            symptoms: ['painful_walking'] },
        { label: 'Instabilité / perte d\'équilibre', symptoms: ['unsteadiness','loss_of_balance'] },
        { label: 'Sensations de rotation',            symptoms: ['spinning_movements'] },
        { label: 'Non',                    symptoms: [] }]}
    ]},
    urinaire: { name: 'Urinaire / Urologie', initialSymptoms: [], questions: [
      { q: "Symptôme urinaire principal ?", options: [
        { label: 'Brûlures en urinant',      symptoms: ['burning_micturition'] },
        { label: "Envie fréquente d'uriner", symptoms: ['polyuria'] },
        { label: 'Douleur bas ventre',       symptoms: ['abdominal_pain'] },
        { label: 'Urine anormale',           symptoms: ['dark_urine'] }]},
      { q: "Changements dans l'urine ?", options: [
        { label: 'Urine foncée',      symptoms: ['dark_urine'] },
        { label: 'Urine trouble',     symptoms: ['cloudy_urine'] },
        { label: "Sang dans l'urine", symptoms: ['dark_urine'] },
        { label: 'Odeur forte',       symptoms: ['foul_smell_of_urine'] }]},
      { q: "Sensation de vessie pas vide ?", options: [
        { label: 'Oui, constamment', symptoms: ['continuous_feel_of_urine','bladder_discomfort'] },
        { label: 'Parfois',          symptoms: ['bladder_discomfort'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Envie constante d'uriner même après avoir uriné ?", options: [
        { label: 'Oui, constamment', symptoms: ['continuous_feel_of_urine'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Pertes ou saignements urinaires anormaux ?", options: [
        { label: 'Oui', symptoms: ['spotting_ urination'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Glycémie irrégulière ou diabète connu ?", options: [
        { label: 'Glycémie irrégulière', symptoms: ['irregular_sugar_level'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Fièvre ou frissons ?", options: [
        { label: 'Fièvre et frissons', symptoms: ['fever','chills'] },
        { label: 'Fièvre seulement',   symptoms: ['fever'] },
        { label: 'Non',                symptoms: [] }]},
      { q: "Douleurs au bas du dos ?", options: [
        { label: 'Oui, douleur intense', symptoms: ['back_pain'] },
        { label: 'Légère gêne',          symptoms: ['back_pain'] },
        { label: 'Non',                  symptoms: [] }]}
    ]},
    peau: { name: 'Peau / Dermatologie', initialSymptoms: [], questions: [
      { q: "Problème de peau ?", options: [
        { label: 'Démangeaisons intenses', symptoms: ['itching'] },
        { label: 'Plaques rouges',         symptoms: ['skin_rash'] },
        { label: 'Boutons / pustules',     symptoms: ['skin_rash','pus_filled_pimples'] },
        { label: 'Ampoules / vésicules',   symptoms: ['blister'] }]},
      { q: "Où apparaît le problème ?", options: [
        { label: 'Visage',        symptoms: ['skin_rash'] },
        { label: 'Corps entier',  symptoms: ['skin_rash','red_spots_over_body'] },
        { label: 'Mains / pieds', symptoms: ['skin_rash'] },
        { label: 'Cuir chevelu',  symptoms: ['skin_rash'] }]},
      { q: "Taches décolorées ou peau qui pèle ?", options: [
        { label: 'Taches décolorées', symptoms: ['dischromic_patches'] },
        { label: 'Peau qui pèle',     symptoms: ['skin_peeling'] },
        { label: 'Les deux',          symptoms: ['dischromic_patches','skin_peeling'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Type de lésion cutanée spécifique ?", options: [
        { label: 'Nodules sous la peau',    symptoms: ['nodal_skin_eruptions'] },
        { label: 'Plaques argentées',       symptoms: ['silver_like_dusting'] },
        { label: 'Croûtes jaunes',          symptoms: ['yellow_crust_ooze','scurring'] },
        { label: 'Rougeurs autour du nez',  symptoms: ['red_sore_around_nose'] },
        { label: 'Non',                     symptoms: [] }]},
      { q: "Fièvre ?", options: [
        { label: 'Oui, forte fièvre', symptoms: ['high_fever'] },
        { label: 'Oui, légère',       symptoms: ['mild_fever'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Ganglions enflés ?", options: [
        { label: 'Oui', symptoms: ['swollen_lymph_nodes'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Ongles affectés ?", options: [
        { label: 'Petites cavités dans les ongles', symptoms: ['small_dents_in_nails'] },
        { label: 'Ongles cassants',  symptoms: ['brittle_nails'] },
        { label: 'Ongles enflammés', symptoms: ['inflammatory_nails'] },
        { label: 'Points noirs',                    symptoms: ['blackheads'] },
        { label: 'Non',              symptoms: [] }]}
    ]},
    endocrinien: { name: 'Endocrinologie / Métabolisme', initialSymptoms: [], questions: [
      { q: "Glycémie irrégulière ou diabète connu ?", options: [
        { label: 'Glycémie irrégulière', symptoms: ['irregular_sugar_level'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Antécédents familiaux de diabète ou thyroïde ?", options: [
        { label: 'Oui, antécédents familiaux', symptoms: ['family_history'] },
        { label: 'Non',                        symptoms: [] }]},
      { q: "Soif ou faim excessive ?", options: [
        { label: 'Soif excessive', symptoms: ['excessive_hunger'] },
        { label: 'Faim excessive', symptoms: ['excessive_hunger'] },
        { label: 'Les deux',       symptoms: ['excessive_hunger'] },
        { label: 'Non',            symptoms: [] }]},
      { q: "Appétit augmenté ?", options: [
        { label: 'Oui', symptoms: ['increased_appetite'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Changements de poids ?", options: [
        { label: 'Prise de poids', symptoms: ['weight_gain','obesity'] },
        { label: 'Perte de poids', symptoms: ['weight_loss'] },
        { label: 'Non',            symptoms: [] }]},
      { q: "Urination fréquente (surtout la nuit) ?", options: [
        { label: 'Oui, très souvent', symptoms: ['polyuria'] },
        { label: 'Parfois',           symptoms: ['polyuria'] },
        { label: 'Non',               symptoms: [] }]},
      { q: "Mains ou pieds froids en permanence ?", options: [
        { label: 'Oui, toujours froid', symptoms: ['cold_hands_and_feets'] },
        { label: 'Parfois',             symptoms: ['cold_hands_and_feets'] },
        { label: 'Non',                 symptoms: [] }]},
      { q: "Vision floue ?", options: [
        { label: 'Oui, souvent', symptoms: ['blurred_and_distorted_vision'] },
        { label: 'Parfois',      symptoms: ['blurred_and_distorted_vision'] },
        { label: 'Non',          symptoms: [] }]},
      { q: "Troubles menstruels ou sautes d'humeur ?", options: [
        { label: 'Cycles irréguliers',   symptoms: ['abnormal_menstruation'] },
        { label: 'Sautes d\'humeur',     symptoms: ['mood_swings'] },
        { label: 'Les deux',             symptoms: ['abnormal_menstruation','mood_swings'] },
        { label: 'Non',                  symptoms: [] }]},
      { q: "Thyroïde gonflée ou ongles cassants ?", options: [
        { label: 'Thyroïde gonflée', symptoms: ['enlarged_thyroid'] },
        { label: 'Ongles cassants',  symptoms: ['brittle_nails'] },
        { label: 'Les deux',         symptoms: ['enlarged_thyroid','brittle_nails'] },
        { label: 'Non',              symptoms: [] }]},
      { q: "Prise de poids inexpliquée ?", options: [
        { label: 'Oui, prise de poids', symptoms: ['weight_gain'] },
        { label: 'Non',                 symptoms: [] }]},
      { q: "Sueurs froides ou tremblements ?", options: [
        { label: 'Sueurs froides', symptoms: ['sweating'] },
        { label: 'Tremblements',   symptoms: [] },
        { label: 'Non',            symptoms: [] }]},
      { q: "Fatigue ou léthargie ?", options: [
        { label: 'Fatigue marquée', symptoms: ['fatigue'] },
        { label: 'Léthargie',       symptoms: ['lethargy'] },
        { label: 'Les deux',        symptoms: ['fatigue','lethargy'] },
        { label: 'Non',             symptoms: [] }]},
      { q: "Anxiété ou agitation ?", options: [
        { label: 'Anxiété',  symptoms: ['anxiety'] },
        { label: 'Agitation', symptoms: ['restlessness'] },
        { label: 'Les deux', symptoms: ['anxiety','restlessness'] },
        { label: 'Non',      symptoms: [] }]},
      { q: "Nausées ou vomissements ?", options: [
        { label: 'Nausées',      symptoms: ['nausea'] },
        { label: 'Vomissements', symptoms: ['vomiting'] },
        { label: 'Les deux',     symptoms: ['nausea','vomiting'] },
        { label: 'Non',          symptoms: [] }]},
      { q: "Maux de tête ?", options: [
        { label: 'Oui', symptoms: ['headache'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Vertiges ?", options: [
        { label: 'Oui', symptoms: ['dizziness'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Humeur triste ou irritabilité ?", options: [
        { label: 'Dépression',   symptoms: ['depression'] },
        { label: 'Irritabilité', symptoms: ['irritability'] },
        { label: 'Les deux',     symptoms: ['depression','irritability'] },
        { label: 'Non',          symptoms: [] }]},
      { q: "Visage / yeux bouffis ou extrémités gonflées ?", options: [
        { label: 'Visage / yeux bouffis', symptoms: ['puffy_face_and_eyes'] },
        { label: 'Extrémités gonflées',   symptoms: ['swollen_extremeties'] },
        { label: 'Les deux',              symptoms: ['puffy_face_and_eyes','swollen_extremeties'] },
        { label: 'Non',                   symptoms: [] }]},
      { q: "Palpitations ou cœur qui bat vite ?", options: [
        { label: 'Palpitations', symptoms: ['palpitations'] },
        { label: 'Rythme rapide', symptoms: ['fast_heart_rate'] },
        { label: 'Les deux',      symptoms: ['palpitations','fast_heart_rate'] },
        { label: 'Non',           symptoms: [] }]},
      { q: "Diarrhée ?", options: [
        { label: 'Oui', symptoms: ['diarrhoea'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Faiblesse musculaire ?", options: [
        { label: 'Oui', symptoms: ['muscle_weakness'] },
        { label: 'Non', symptoms: [] }]},
      { q: "Fourmillements des lèvres ou élocution difficile ?", options: [
        { label: 'Fourmillements des lèvres', symptoms: ['drying_and_tingling_lips'] },
        { label: 'Élocution difficile',       symptoms: ['slurred_speech'] },
        { label: 'Les deux',                  symptoms: ['drying_and_tingling_lips','slurred_speech'] },
        { label: 'Non',                       symptoms: [] }]}
    ]}
  };

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.restoreSessionState();
    this.checkHealth();
  }

  ngOnDestroy(): void {
    this.isResultPanelOpen = false;
    this.persistSessionState();
  }

  checkHealth(): void {
    this.http.get<any>(`${this.API_BASE}/health`).subscribe({
      next: (d) => { this.apiOnline = true; this.apiSymptomCount = d.symptoms; this.cdr.detectChanges(); },
      error: ()  => { this.apiOnline = false; this.cdr.detectChanges(); }
    });
  }

  startChat(): void {
    this.chatStarted = true;
    this.resetState();
    this.cdr.detectChanges();
    this.botMessage("Bonjour ! Je suis votre assistant médical DiagnoSense. 👋\n\nJe vais vous poser quelques questions pour mieux comprendre vos symptômes.");
    setTimeout(() => {
      this.state.step = 'duration';
      this.botMessage("Depuis combien de temps ressentez-vous ces symptômes ?", [
        { label: 'Moins de 24h',       value: 'acute'   },
        { label: '2-3 jours',          value: 'recent'  },
        { label: 'Une semaine',        value: 'week'    },
        { label: "Plus d'une semaine", value: 'chronic' }
      ]);
    }, 900);
  }

  // ─────────────────────────────────────────────────────────────────
  // QUICK REPLY — button only, mousedown prevention in HTML stops
  // textarea from receiving spurious events
  // ─────────────────────────────────────────────────────────────────
  handleQuickReply(reply: QuickReply): void {
    // Extra safety: clear userInput so sendTextMessage can't fire with stale text
    this.userInput = '';
    this.addUserMessage(reply.label);
    this.quickReplies = [];
    this.cdr.detectChanges();

    switch (this.state.step) {
      case 'duration':      this.handleDuration(reply.value);      break;
      case 'bodySystem':    this.handleBodySystem(reply.value);    break;
      case 'flowQuestions': this.handleFlowAnswer(reply.label);    break;
      case 'additional':    this.handleAdditional(reply.value);    break;
      case 'severity':      this.handleSeverity(reply.value);      break;
      case 'postResult':    this.handlePostResult(reply.value);    break;
      case 'freeTextReady': this.handleFreeTextReady(reply.value); break;
      case 'textFollowupConsent': this.handleTextFollowupConsent(reply.value); break;
      case 'textFollowup': this.handleTextFollowupAnswer(reply.value); break;
      case 'refineBodySystem': this.handleRefinementBodySystem(reply.value); break;
      case 'refineSymptoms':
      case 'refineActions': this.handleRefineActions(reply.value); break;
    }
    this.persistSessionState();
  }

  handleDuration(value: string): void {
    this.state.duration = value;
    setTimeout(() => this.askBodySystem(), 100);
  }

  askBodySystem(): void {
    this.state.step = 'bodySystem';
    this.botMessage("Quelle zone de votre corps est principalement affectée ?", [
      { label: '🌡️ Fièvre / Général',      value: 'fievre'       },
      { label: '🧠 Tête / Maux de tête',    value: 'tete'         },
      { label: '🧠 Neurologie / Système nerveux', value: 'neurologique' },
      { label: '🫁 Toux / Respiration',     value: 'respiratoire' },
      { label: '❤️ Poitrine / Cœur',       value: 'cardiaque'    },
      { label: '🤢 Ventre / Digestion',     value: 'digestif'     },
      { label: '🦴 Articulations / Dos',    value: 'articulaire'  },
      { label: '🔬 Urinaire',              value: 'urinaire'     },
      { label: '🩹 Peau',                  value: 'peau'         },
      { label: '⚗️ Fatigue / Métabolisme', value: 'endocrinien'  }
    ]);
  }

  handleBodySystem(value: string): void {
    this.state.currentFlow = value;
    this.state.flowStep = 0;
    this.state.collectedSymptoms = [...this.flows[value].initialSymptoms];
    this.state.step = 'flowQuestions';
    setTimeout(() => {
      this.botMessage(`Compris. Je vais vous poser des questions sur ${this.flows[value].name}.`);
      setTimeout(() => this.askNextFlowQuestion(), 100);
    }, 500);
  }

  askNextFlowQuestion(): void {
    const flow = this.flows[this.state.currentFlow!];
    if (this.state.flowStep >= flow.questions.length) { this.askAdditional(); return; }
    const q = flow.questions[this.state.flowStep];
    this.botMessage(q.q, q.options.map(o => ({ label: o.label, value: o.label })));
  }

  handleFlowAnswer(label: string): void {
    const flow = this.flows[this.state.currentFlow!];
    const q    = flow.questions[this.state.flowStep];
    const opt  = q.options.find(o => o.label === label);
    if (opt) opt.symptoms.forEach(s => { if (!this.state.collectedSymptoms.includes(s)) this.state.collectedSymptoms.push(s); });
    this.state.flowStep++;
    setTimeout(() => this.askNextFlowQuestion(), 100);
  }

  askAdditional(): void {
    this.state.step = 'additional';
    this.botMessage("Avez-vous d'autres symptômes ?", [
      { label: '😰 Fatigue intense',    value: 'fatigue'          },
      { label: '🌡️ Fièvre',           value: 'fever'            },
      { label: '😴 Insomnie / Anxiété', value: 'restlessness'     },
      { label: "😔 Perte d'appétit",   value: 'loss_of_appetite' },
      { label: '➡️ Non, continuer',    value: 'none'             }
    ]);
  }

  handleAdditional(value: string): void {
    if (value === 'none') { setTimeout(() => this.askSeverity(), 100); }
    else {
      if (!this.state.collectedSymptoms.includes(value)) this.state.collectedSymptoms.push(value);
      setTimeout(() => this.askAdditional(), 100);
    }
  }

  askSeverity(): void {
    this.state.step = 'severity';
    this.botMessage("Sur une échelle de 1 à 10, l'intensité de vos symptômes ?", [
      { label: '1-3 — Léger',        value: 'mild'     },
      { label: '4-6 — Modéré',       value: 'moderate' },
      { label: '7-9 — Intense',      value: 'severe'   },
      { label: '10 — Insupportable', value: 'critical' }
    ]);
  }

  handleSeverity(value: string): void {
    this.state.severity = value;
    if (value === 'critical') {
      setTimeout(() => {
        this.botMessage("⚠️ Vos symptômes semblent très intenses. Consultez un médecin ou appelez le 15.\n\nJe continue l'analyse...");
        setTimeout(() => this.runDiagnosis(), 100);
      }, 600);
    } else { setTimeout(() => this.runDiagnosis(), 100); }
  }

  runDiagnosis(): void {
    if (this.state.collectedSymptoms.length < 3) {
      this.state.step = 'freeTextReady';
      this.botMessage(
        "J'ai besoin d'au moins 3 symptômes pour un diagnostic fiable. Continuons la consultation.",
        [{ label: '➕ Continuer la consultation', value: 'use_guided' }]
      );
      return;
    }

    this.state.step = 'diagnosing';
    this.messages.push({ from: 'bot', text: "Merci. J'analyse vos symptômes...", time: this.getTime() });
    this.isTyping = true;
    this.cdr.detectChanges();
    this.scrollToBottom();
    this.http.post<DiagnosisResult>(`${this.API_BASE}/predict`, { symptoms: this.state.collectedSymptoms }).subscribe({
      next: (data) => {
        this.isTyping = false;
        if (this.shouldRunDiagnosisOptimization(data)) {
          if (this.diagnosisOptimizationRound === 0) {
            this.showResult(data, { skipPostActions: true, appendResultCard: true, forceOpenPanel: true });
          } else {
            this.showResult(data, { skipPostActions: true, appendResultCard: true, forceOpenPanel: true });
          }
          this.openUpdatedReportPanel();
          this.beginDiagnosisOptimization(data);
        } else {
          if (this.followupMode === 'diagnosis' && this.diagnosisOptimizationRound > 0) {
            this.showResult(data, { skipPostActions: true, appendResultCard: true, forceOpenPanel: true });
            this.openUpdatedReportPanel();
            this.followupMode = 'none';
            this.isRefinementMode = false;
            this.state.step = 'postResult';
            this.botMessage(
              `✅ Affinage terminé. Confiance mise à jour: **${data.confidence}%**. Le rapport mis à jour est ouvert.`,
              [
                { label: '📋 Voir rapport mis à jour', value: 'view_updated_report' },
                { label: '➕ Continuer l\'affinage', value: 'refine' },
                { label: '🔄 Nouvelle consultation', value: 'restart' }
              ]
            );
          } else {
            this.diagnosisOptimizationRound = 0;
            this.followupMode = 'none';
            this.showResult(data);
          }
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isTyping = false;
        this.botMessage("❌ Erreur de connexion à l'API. Vérifiez que Flask est démarré sur le port 5000.");
        this.cdr.detectChanges();
      }
    });
  }

  showResult(data: DiagnosisResult, options?: { skipPostActions?: boolean; appendResultCard?: boolean; forceOpenPanel?: boolean }): void {
    const skipPostActions = !!options?.skipPostActions;
    const appendResultCard = options?.appendResultCard !== false;
    const forceOpenPanel = options?.forceOpenPanel !== false;

    this.activeResult = this.normalizeDiagnosisResult(data);
    this.isDiseaseDescriptionExpanded = false;
    this.panelOpenLockUntil = Date.now() + 3000;
    if (forceOpenPanel) this.openUpdatedReportPanel();
    if (appendResultCard) {
      this.messages.push({ from: 'bot', text: '', time: this.getTime(), isResult: true, resultData: this.activeResult });
    }
    this.cdr.detectChanges();
    this.loadRecommendedDoctors(data.specialist);
    this.persistSessionState();

    if (skipPostActions) {
      this.scrollToBottom();
      return;
    }

    setTimeout(() => {
      const count = data.symptoms_received?.length || this.state.collectedSymptoms.length;
      this.botMessage(`Sur la base de **${count}** symptômes analysés, le diagnostic probable est **${this.toFrenchDisease(data.disease)}** avec **${data.confidence}%** de confiance.\n\nJe recommande un(e) **${this.toFrenchSpecialist(data.specialist)}**. 🏥`);
      setTimeout(() => {
        this.state.step = 'postResult';
        this.botMessage("Que souhaitez-vous faire ?", [
          { label: '➕ Ajouter des symptômes', value: 'refine'       },
          { label: '📋 Voir mes symptômes',    value: 'showsymptoms' },
          { label: '🔄 Nouvelle consultation', value: 'restart'      }
        ]);
      }, 800);
    }, 400);
    this.scrollToBottom();
  }

  loadRecommendedDoctors(specialist: string): void {
    this.doctorsLoading = true;
    this.recommendedDoctors = [];
    this.cdr.detectChanges();
    this.http.get<any[]>(`${this.SPRING_BASE}/api/medecins`).subscribe({
      next: (doctors) => {
        const activeDoctors = doctors.filter(d => d.statut === 'ACTIF');
        const wantedGroup = this.getTargetSpecialtyGroup(specialist || '');
        const matched = activeDoctors.filter(d => this.getSpecialtyGroups(d.specialite || '').includes(wantedGroup));

        // Never fallback to unrelated specialties. If no match, return none.
        this.recommendedDoctors = matched.slice(0, 3);
        this.doctorsLoading = false;
        this.cdr.detectChanges();
        this.persistSessionState();
      },
      error: () => {
        this.doctorsLoading = false;
        this.recommendedDoctors = [];
        this.cdr.detectChanges();
        this.persistSessionState();
      }
    });
  }

  private normalizeSpecialty(value: string): string {
    return (value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private getTargetSpecialtyGroup(value: string): string {
    const s = this.normalizeSpecialty(value);
    if (/\bcardio|cardiolog/.test(s)) return 'cardio';
    if (/\bderm|peau/.test(s)) return 'derma';
    if (/\bneuro|neurolog/.test(s)) return 'neuro';
    if (/\bgastro/.test(s)) return 'gastro';
    if (/\bpneumo|respir/.test(s)) return 'pneumo';
    if (/\bendocr|diabet/.test(s)) return 'endocr';
    if (/\brhumato|arthro/.test(s)) return 'rhumato';
    if (/\burolog|urologie|urologue/.test(s)) return 'uro';
    if (/\borl|oto|rhino/.test(s)) return 'orl';
    if (/\bgeneral|g[eé]n[eé]ral|interne|generaliste/.test(s)) return 'general';
    return 'unknown';
  }

  private getSpecialtyGroups(value: string): string[] {
    const s = this.normalizeSpecialty(value);
    const groups: string[] = [];
    if (/\bcardio|cardiolog/.test(s)) groups.push('cardio');
    if (/\bderm|peau/.test(s)) groups.push('derma');
    if (/\bneuro|neurolog/.test(s)) groups.push('neuro');
    if (/\bgastro/.test(s)) groups.push('gastro');
    if (/\bpneumo|respir/.test(s)) groups.push('pneumo');
    if (/\bendocr|diabet/.test(s)) groups.push('endocr');
    if (/\brhumato|arthro/.test(s)) groups.push('rhumato');
    if (/\burolog|urologie|urologue/.test(s)) groups.push('uro');
    if (/\borl|oto|rhino/.test(s)) groups.push('orl');
    if (/\bgeneral|g[eé]n[eé]ral|interne|generaliste/.test(s)) groups.push('general');
    // Unknown specialties should remain unknown and never be treated as general medicine.
    if (groups.length === 0) groups.push('unknown');
    return groups;
  }

  private getSpecialtyAliases(normalizedSpecialist: string): string[] {
    const aliasMap: Array<{ key: string; aliases: string[] }> = [
      { key: 'cardio', aliases: ['cardio', 'cardiolog'] },
      { key: 'derma', aliases: ['derma', 'peau'] },
      { key: 'neuro', aliases: ['neuro'] },
      { key: 'gastro', aliases: ['gastro'] },
      { key: 'pneumo', aliases: ['pneumo', 'respir'] },
      { key: 'endocr', aliases: ['endocr', 'diabet'] },
      { key: 'rhumato', aliases: ['rhumato', 'arthro'] },
      { key: 'urolog', aliases: ['urolog'] },
      { key: 'orl', aliases: ['orl', 'oto', 'rhino'] },
      { key: 'medecine generale', aliases: ['general', 'interne', 'medecin generaliste'] }
    ];

    for (const entry of aliasMap) {
      if (normalizedSpecialist.includes(entry.key)) {
        return entry.aliases;
      }
    }

    return normalizedSpecialist ? [normalizedSpecialist] : ['general'];
  }

  extractSpecialtyKeyword(specialist: string): string {
    const map: Record<string,string> = {
      'dermatologue':'derm','cardiologue':'cardio','pneumologue':'pneumo',
      'neurologue':'neuro','gastro':'gastro','rhumatologue':'rhumato',
      'urologue':'urol','endocrinologue':'endocrin','infectiologue':'infectio',
    };
    const lower = specialist.toLowerCase();
    for (const [key, kw] of Object.entries(map)) { if (lower.includes(key.substring(0,5))) return kw; }
    return lower.substring(0, 5);
  }

  handlePostResult(value: string): void {
    if (value === 'view_updated_report') {
      this.openResultPanel();
      return;
    }
    if (value === 'restart') {
      setTimeout(() => this.resetChat(), 100);
      return;
    }
    if (value === 'refine') {
      this.startRefinement();
      return;
    }
    this.botMessage(`Symptômes collectés :\n\n${this.state.collectedSymptoms.map(s => '• ' + this.toFrenchSymptom(s)).join('\n')}`);
  }

  startRefinement(): void {
    this.isRefinementMode = true;
    this.state.step = 'refineBodySystem';
    this.isResultPanelOpen = false;
    this.askRefinementBodySystem();
    this.persistSessionState();
  }

  private askRefinementBodySystem(): void {
    const replies = this.getRefinementFlowReplies();
    this.botMessage(
      'Parfait. Continuons la consultation guidée pour améliorer la précision.\n\nChoisissez un nouveau symptôme principal (non encore exploré) :',
      replies
    );
  }

  private getRefinementFlowReplies(): QuickReply[] {
    const freshChoices = this.flowChoices.filter(c => {
      const flow = this.flows[c.flowKey];
      return !flow.initialSymptoms.some(sym => this.state.collectedSymptoms.includes(sym));
    });

    const source = freshChoices.length > 0 ? freshChoices : this.flowChoices;
    const flowReplies = source.map(c => ({ label: `${c.icon} ${c.label}`, value: `refineflow:${c.flowKey}` }));
    return [...flowReplies, { label: '🔬 Afficher le rapport mis à jour', value: 'rerun' }];
  }

  handleRefinementBodySystem(value: string): void {
    if (value === 'rerun') {
      this.state.severity = this.state.severity || 'moderate';
      this.isRefinementMode = false;
      this.runDiagnosis();
      return;
    }

    if (!value.startsWith('refineflow:')) {
      return;
    }

    const flowKey = value.replace('refineflow:', '');
    if (!this.flows[flowKey]) {
      return;
    }

    this.state.currentFlow = flowKey;
    this.state.flowStep = 0;
    this.flows[flowKey].initialSymptoms.forEach(sym => {
      if (!this.state.collectedSymptoms.includes(sym)) this.state.collectedSymptoms.push(sym);
    });
    this.state.step = 'refineSymptoms';

    setTimeout(() => {
      this.botMessage(`Très bien. Nous continuons avec **${this.flows[flowKey].name}**.`);
      setTimeout(() => this.askNextRefinementFlowQuestion(), 100);
    }, 300);
  }

  private askNextRefinementFlowQuestion(): void {
    const flow = this.flows[this.state.currentFlow!];
    if (!flow) {
      this.state.step = 'refineActions';
      this.botMessage('Je n\'ai pas trouvé de parcours correspondant. Vous pouvez choisir un autre symptôme principal.', this.getRefinementFlowReplies());
      return;
    }
    if (this.state.flowStep >= flow.questions.length) {
      this.state.step = 'refineActions';
      this.botMessage(
        `Parfait. Nous avons enrichi votre dossier à **${this.state.collectedSymptoms.length}** symptômes.`,
        [
          { label: '🔬 Afficher le rapport mis à jour', value: 'rerun' },
          { label: '➕ Ajouter un autre symptôme principal', value: 'pick_another_flow' },
          { label: '📋 Voir mes symptômes', value: 'showsymptoms' }
        ]
      );
      return;
    }

    const q = flow.questions[this.state.flowStep];
    this.botMessage(q.q, q.options.map(o => ({ label: o.label, value: `refineopt:${o.label}` })));
  }

  private handleRefinementFlowAnswer(label: string): void {
    const flow = this.flows[this.state.currentFlow!];
    if (!flow) return;
    const q = flow.questions[this.state.flowStep];
    const opt = q.options.find(o => o.label === label);
    if (opt) {
      opt.symptoms.forEach(s => {
        if (!this.state.collectedSymptoms.includes(s)) this.state.collectedSymptoms.push(s);
      });
    }
    this.state.flowStep++;
    setTimeout(() => this.askNextRefinementFlowQuestion(), 520);
  }

  handleRefineActions(value: string): void {
    if (value.startsWith('refineopt:')) {
      this.handleRefinementFlowAnswer(value.replace('refineopt:', ''));
      return;
    }

    if (value.startsWith('refineflow:')) {
      this.handleRefinementBodySystem(value);
      return;
    }

    if (value === 'rerun') {
      this.state.severity = this.state.severity || 'moderate';
      this.isRefinementMode = false;
      this.runDiagnosis();
      return;
    }
    if (value === 'showsymptoms') {
      this.botMessage(`Symptômes collectés :\n\n${this.state.collectedSymptoms.map(s => '• ' + this.toFrenchSymptom(s)).join('\n')}`);
      return;
    }

    if (value === 'pick_another_flow') {
      this.state.step = 'refineBodySystem';
      this.askRefinementBodySystem();
      return;
    }

    if (value === 'refine_more') {
      this.state.step = 'refineBodySystem';
      this.askRefinementBodySystem();
      return;
    }
    this.state.step = 'refineBodySystem';
  }
  bookWithDoctor(doctor: any): void {
    this.isResultPanelOpen = false;
    this.persistSessionState();
    this.navigateToRdv.emit({
      doctor,
      aiResult: this.activeResult
        ? {
            aiDiagnosis: this.activeResult.disease,
            aiConfidence: this.activeResult.confidence,
            symptomsReported: this.getResultSymptoms(this.activeResult)
          }
        : null
    });
  }

  handleFreeTextReady(value: string): void {
    if (value === 'diagnose_now') {
      this.state.severity = 'moderate';
      this.runDiagnosis();
    } else if (value === 'use_guided') {
      this.state.step = 'duration';
      this.botMessage("Depuis combien de temps ressentez-vous ces symptômes ?", [
        { label: 'Moins de 24h',       value: 'acute'   },
        { label: '2-3 jours',          value: 'recent'  },
        { label: 'Une semaine',        value: 'week'    },
        { label: "Plus d'une semaine", value: 'chronic' }
      ]);
    }
  }

  private shouldRunDiagnosisOptimization(data: DiagnosisResult): boolean {
    const hasFollowups = (data.follow_up_questions || []).length > 0;
    const hasMismatchChecks = (data.mismatch_questions || []).length > 0;
    const hasAnyQuestions = hasFollowups || hasMismatchChecks;
    const gap = data.confidence_gap ?? 0;
    const targetReached = data.confidence >= this.TARGET_DIAGNOSIS_CONFIDENCE || (data.confidence >= 62 && gap >= 45);
    if (!hasAnyQuestions) return false;
    if (this.diagnosisOptimizationRound < this.MIN_DIAGNOSIS_OPT_ROUNDS) return true;
    return !targetReached && this.diagnosisOptimizationRound < this.MAX_DIAGNOSIS_OPT_ROUNDS;
  }

  private beginDiagnosisOptimization(data: DiagnosisResult): void {
    this.followupMode = 'diagnosis';
    const candidates = data.likely_candidates || [];
    const mismatchChecks = (data.mismatch_questions || []).map(q => ({
      ...q,
      question: q.question || `Pour confirmer, êtes-vous sûr(e) d'avoir ${this.toFrenchSymptom(q.symptom)} ?`,
      mode: 'confirm' as const
    }));
    const followups = (data.follow_up_questions || []).map(q => ({
      ...q,
      question: q.question || `Avez-vous aussi ${this.toFrenchSymptom(q.symptom)} ?`,
      mode: 'explore' as const
    }));
    const combinedQuestions: FollowUpQuestion[] = [...mismatchChecks, ...followups];
    // Keep the last computed report accessible while we ask clarifying questions.
    this.activeResult = data;
    this.persistSessionState();
    const round = this.diagnosisOptimizationRound + 1;
    this.botMessage(`🔎 Confiance actuelle: **${data.confidence}%**. Cycle d'affinage **${round}/${this.MAX_DIAGNOSIS_OPT_ROUNDS}** : je vais vérifier les symptômes incertains et poser des questions ciblées.`);
    setTimeout(() => this.beginTextFollowup(candidates, combinedQuestions), 450);
  }

  private formatLikelyCandidates(candidates: LikelyCandidate[]): string {
    if (!candidates?.length) return '';
    return candidates
      .slice(0, 3)
      .map(c => `• ${this.toFrenchDisease(c.disease)} (${c.confidence}%)`)
      .join('\n');
  }

  private beginTextFollowup(candidates: LikelyCandidate[], followups: FollowUpQuestion[]): void {
    const keepDiagnosisConsent = this.followupMode === 'diagnosis' && this.followupConsentGranted;
    this.followupMode = this.followupMode === 'diagnosis' ? 'diagnosis' : 'text';
    this.textFollowupQueue = [...(followups || [])].slice(0, 8);
    this.currentTextFollowup = null;
    this.pendingFollowupQuestion = null;
    this.followupConsentGranted = keepDiagnosisConsent;

    const topText = this.formatLikelyCandidates(candidates || []);
    if (topText) {
      this.botMessage(`Pour améliorer la précision, voici les diagnostics probables :\n\n${topText}`);
    }

    this.askNextTextFollowup();
  }

  private askNextTextFollowup(): void {
    const next = this.textFollowupQueue.shift() || null;
    this.pendingFollowupQuestion = next;
    this.currentTextFollowup = null;

    if (!next) {
      if (this.followupMode === 'diagnosis') {
        this.diagnosisOptimizationRound++;
        this.botMessage('Parfait, je relance le diagnostic avec ces confirmations...');
        setTimeout(() => this.runDiagnosis(), 100);
      } else {
        this.state.step = 'freeTextReady';
        this.followupMode = 'none';
        this.botMessage(
          `Parfait. J'ai maintenant **${this.state.collectedSymptoms.length}** symptôme(s). Voulez-vous lancer le diagnostic ?`,
          [
            { label: '🔬 Lancer le diagnostic', value: 'diagnose_now' },
            { label: '📋 Continuer la consultation guidée', value: 'use_guided' }
          ]
        );
      }
      return;
    }

    if (!this.followupConsentGranted) {
      this.state.step = 'textFollowupConsent';
      const consentReplies: QuickReply[] = [
        { label: 'Oui, continuer', value: 'yes' },
        { label: 'Non, arrêter', value: 'no' }
      ];
      this.botMessage('Souhaitez-vous continuer la conversation pour affiner le diagnostic ?', consentReplies);
      return;
    }

    this.askPendingFollowupQuestion();
  }

  private askPendingFollowupQuestion(): void {
    const next = this.pendingFollowupQuestion;
    if (!next) {
      this.askNextTextFollowup();
      return;
    }

    this.currentTextFollowup = next;
    this.state.step = 'textFollowup';
    const replies: QuickReply[] = [
      { label: 'Oui', value: 'yes' },
      { label: 'Non', value: 'no' },
      { label: 'Passer', value: 'skip' }
    ];
    const mode = next.mode || 'explore';
    const question = mode === 'confirm'
      ? `Êtes-vous sûr(e) d'avoir **${this.toFrenchSymptom(next.symptom)}** ?`
      : `Avez-vous aussi **${this.toFrenchSymptom(next.symptom)}** ?`;
    this.botMessage(question, replies);
  }

  private handleTextFollowupConsent(value: string): void {
    if (value === 'no') {
      if (this.followupMode === 'diagnosis') {
        this.followupMode = 'none';
        this.state.step = 'postResult';
        this.botMessage('D’accord. Vous pouvez consulter le rapport actuel ou continuer plus tard.', [
          { label: '➕ Ajouter des symptômes', value: 'refine' },
          { label: '📋 Voir mes symptômes', value: 'showsymptoms' },
          { label: '🔄 Nouvelle consultation', value: 'restart' }
        ]);
      } else {
        this.followupMode = 'none';
        this.state.step = 'freeTextReady';
        this.botMessage('Très bien. Voulez-vous lancer le diagnostic maintenant ?', [
          { label: '🔬 Lancer le diagnostic', value: 'diagnose_now' },
          { label: '📋 Continuer la consultation guidée', value: 'use_guided' }
        ]);
      }
      return;
    }

    this.followupConsentGranted = true;
    this.askPendingFollowupQuestion();
  }

  private handleTextFollowupAnswer(value: string): void {
    if (this.currentTextFollowup?.symptom) {
      const symptom = this.currentTextFollowup.symptom;
      const mode = this.currentTextFollowup.mode || 'explore';

      if (mode === 'confirm') {
        if (value === 'no') {
          this.state.collectedSymptoms = this.state.collectedSymptoms.filter(s => s !== symptom);
          this.botMessage(`Merci, je retire **${this.toFrenchSymptom(symptom)}** pour éviter une mauvaise orientation.`);
        }
      } else if (value === 'yes') {
        if (!this.state.collectedSymptoms.includes(symptom)) {
          this.state.collectedSymptoms.push(symptom);
        }
      }
    }
    this.askNextTextFollowup();
  }

  // ─────────────────────────────────────────────────────────────────
  // FREE TEXT SEND — only triggered by the ➤ button click
  // Requires minimum 5 characters to prevent accidental sends
  // ─────────────────────────────────────────────────────────────────
  sendTextMessage(): void {
    const text = this.userInput.trim();
    // GUARD: minimum 5 chars prevents short words like "non", "oui" being sent accidentally
    if (!text || text.length < 2 || this.isTyping) return;

    this.userInput = '';
    this.cdr.detectChanges();

    if (!this.chatStarted) {
      this.chatStarted = true;
      this.resetState();
      this.cdr.detectChanges();
    }

    this.addUserMessage(text);
    this.isTyping = true;
    this.cdr.detectChanges();

    if (this.state.step === 'duration') {
      const days = this.parseDurationText(text);
      if (days !== null) {
        this.state.duration = days;
        this.askBodySystem();
        return;
      }
    }

    if (this.state.step === 'bodySystem') {
      const t = text.toLowerCase().trim();
      
      const bodySystemMap: { [key: string]: string } = {
        'peau': 'peau',
        'piel': 'peau',
        'tete': 'tete',
        'tête': 'tete',
        'mal de tete': 'tete',
        'maux de tete': 'tete',
        'toux': 'respiratoire',
        'respiration': 'respiratoire',
        'poumons': 'respiratoire',
        'respiratoire': 'respiratoire',
        'ventre': 'digestif',
        'digestion': 'digestif',
        'estomac': 'digestif',
        'digestif': 'digestif',
        'coeur': 'cardiaque',
        'cœur': 'cardiaque',
        'poitrine': 'cardiaque',
        'cardiaque': 'cardiaque',
        'fievre': 'fievre',
        'fièvre': 'fievre',
        'general': 'fievre',
        'général': 'fievre',
        'dos': 'articulaire',
        'articulations': 'articulaire',
        'muscles': 'articulaire',
        'articulaire': 'articulaire',
        'urinaire': 'urinaire',
        'urine': 'urinaire',
        'uriner': 'urinaire',
        'neurologie': 'neurologique',
        'neurologique': 'neurologique',
        'nerfs': 'neurologique',
        'fatigue': 'endocrinien',
        'metabolisme': 'endocrinien',
        'endocrinien': 'endocrinien',
      };

      const matched = Object.keys(bodySystemMap).find(k => t.includes(k));
      if (matched) {
        this.handleBodySystem(bodySystemMap[matched]);
        return;
      }
    }

    this.http.post<FrenchPredictResponse>(`${this.API_BASE}/predict-from-french`, { text, current_step: this.state.step }).subscribe({
      next: (data) => {
        this.isTyping = false;
        const detected: string[] = data.detected_symptoms || [];

        if (detected.length > 0) {
          detected.forEach((s: string) => {
            if (!this.state.collectedSymptoms.includes(s)) this.state.collectedSymptoms.push(s);
          });
          const names = detected.map((s: string) => this.toFrenchSymptom(s)).join(', ');

          const mismatchChecks = (data.mismatch_questions || []).map(q => ({ ...q, mode: 'confirm' as const }));
          const followups = (data.follow_up_questions || []).map(q => ({ ...q, mode: 'explore' as const }));
          const combinedQuestions: FollowUpQuestion[] = [...mismatchChecks, ...followups];
          const likelyCandidates = data.likely_candidates || [];
          const needsClarification = data.needs_clarification ?? (data.confidence < 70 || (data.confidence_gap ?? 0) < 8);
          if (needsClarification && combinedQuestions.length > 0) {
            this.followupMode = 'text';
            this.botMessage(`✅ Symptômes détectés : **${names}**`);
            setTimeout(() => this.beginTextFollowup(likelyCandidates, combinedQuestions), 450);
            this.cdr.detectChanges();
            return;
          }

          if (this.state.step === 'refineSymptoms' || this.isRefinementMode) {
            this.state.step = 'refineActions';
            this.botMessage(
              `✅ Symptômes ajoutés : **${names}**\n\nTotal actuel : **${this.state.collectedSymptoms.length}** symptômes. Voulez-vous relancer le diagnostic ?`,
              [
                { label: '🔬 Relancer le diagnostic', value: 'rerun' },
                { label: '➕ Ajouter un autre symptôme principal', value: 'pick_another_flow' },
                { label: '📋 Voir mes symptômes', value: 'showsymptoms' }
              ]
            );
            this.cdr.detectChanges();
            return;
          }

          if (this.state.collectedSymptoms.length >= 3) {
            this.state.step = 'freeTextReady';
            this.botMessage(
              `✅ Symptômes détectés : **${names}**\n\nJ'ai **${this.state.collectedSymptoms.length}** symptôme(s). Lancer le diagnostic ou continuer la consultation guidée ?`,
              [
                { label: '🔬 Lancer le diagnostic',              value: 'diagnose_now' },
                { label: '📋 Continuer la consultation guidée',  value: 'use_guided'   }
              ]
            );
          } else {
            this.botMessage(`✅ Noté : **${names}**. Décrivez d'autres symptômes ou utilisez la consultation guidée.`);
            if (!this.chatStarted || this.state.step === 'welcome') {
              setTimeout(() => this.startChat(), 100);
            }
          }
        } else {
          this.botMessage(
            '🤔 Je n\'ai pas reconnu de symptômes précis.\n\nEssayez : **"j\'ai de la fièvre, mal à la tête et je tousse"**',
            !this.chatStarted ? [{ label: '🩺 Démarrer la consultation guidée', value: 'use_guided' }] : []
          );
          if (!this.chatStarted) this.state.step = 'freeTextReady';
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isTyping = false;
        this.botMessage('⚠️ Impossible de joindre l\'API Flask (port 5000).');
        this.cdr.detectChanges();
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────
  // KEYBOARD HANDLER — only sends on Enter if text is >= 5 chars
  // This stops short accidental sends completely
  // ─────────────────────────────────────────────────────────────────
  handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      const text = this.userInput.trim();
      if (text.length >= 2 && !this.isTyping) {
        this.sendTextMessage();
      }
    }
  }

  botMessage(text: string, replies: QuickReply[] = []): void {
    this.isTyping = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.isTyping = false;
      this.messages.push({ from: 'bot', text, time: this.getTime() });
      if (replies.length) this.quickReplies = replies;
      this.cdr.detectChanges();
      this.scrollToBottom();
    }, 600);
  }

  addUserMessage(text: string): void {
    this.messages.push({ from: 'user', text, time: this.getTime() });
    this.cdr.detectChanges();
    this.scrollToBottom();
  }

  parseDurationText(text: string): string | null {
    const t = text.toLowerCase();
    if (t.includes('semaine') || t.includes('7 jour')) return 'week';
    if (t.includes('mois')) return 'month';
    if (t.includes('hier') || t.includes('24h') || t.includes('aujourd')) return 'day';
    if (t.includes('heure')) return 'hours';
    if (/\b[23]\b.*jour/.test(t) || t.includes('quelques jours')) return 'days';
    return null;
  }

  resetChat(): void {
    this.messages = [];
    this.quickReplies = [];
    this.chatStarted = false;
    this.userInput = '';
    this.recommendedDoctors = [];
    this.doctorsLoading = false;
    this.isResultPanelOpen = false;
    this.activeResult = null;
    this.isRefinementMode = false;
    this.textFollowupQueue = [];
    this.currentTextFollowup = null;
    this.followupMode = 'none';
    this.followupConsentGranted = false;
    this.diagnosisOptimizationRound = 0;
    this.resetState();
    sessionStorage.removeItem(this.STORAGE_KEY);
    this.cdr.detectChanges();
  }

  resetState(): void {
    this.state = { step: 'welcome', collectedSymptoms: [], currentFlow: null, flowStep: 0, duration: null, severity: null };
    this.textFollowupQueue = [];
    this.currentTextFollowup = null;
    this.followupMode = 'none';
    this.followupConsentGranted = false;
    this.diagnosisOptimizationRound = 0;
  }

  getTime(): string { return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  replaceUnderscores(s: string): string { return s.replace(/_/g, ' '); }
  getConfidenceColor(c: number): string {
    if (c >= 50) return '#00d4b4'; if (c >= 35) return '#ffb547'; return '#ff5f7e';
  }
  getConfidenceGradient(c: number): string {
    if (c >= 50) return 'linear-gradient(90deg,#638eff,#00d4b4)';
    if (c >= 35) return 'linear-gradient(90deg,#638eff,#ffb547)';
    return 'linear-gradient(90deg,#638eff,#ff5f7e)';
  }
  getDurationLabel(): string {
    const m: any = { acute:'< 24h', recent:'2-3 jours', week:'1 semaine', chronic:'> 1 semaine' };
    return m[this.state.duration || ''] || 'Non précisé';
  }
  getSeverityLabel(): string {
    const m: any = { mild:'Léger', moderate:'Modéré', severe:'Intense', critical:'Critique' };
    return m[this.state.severity || ''] || 'Non précisé';
  }
  formatText(text: string): string {
    return text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
  }
  openResultPanel(): void {
    if (this.activeResult) {
      this.panelOpenLockUntil = Date.now() + 3000;
      this.openUpdatedReportPanel();
    }
  }

  private openUpdatedReportPanel(): void {
    if (!this.activeResult) return;
    const reopenDelays = [0, 120, 360, 900];
    for (const delay of reopenDelays) {
      setTimeout(() => {
        if (!this.activeResult) return;
        this.isResultPanelOpen = true;
        this.persistSessionState();
        this.cdr.detectChanges();
      }, delay);
    }
  }

  closeResultPanel(): void {
    if (Date.now() < this.panelOpenLockUntil) {
      return;
    }
    this.isResultPanelOpen = false;
    this.persistSessionState();
  }
  continueRefiningFromPanel(): void {
    this.isResultPanelOpen = false;
    this.isRefinementMode = true;
    this.followupMode = 'diagnosis';
    if (this.activeResult) {
      this.beginDiagnosisOptimization(this.activeResult);
    } else {
      this.runDiagnosis();
    }
  }
  toFrenchDisease(disease: string): string {
    return this.diseaseLabelMap[disease] || disease;
  }
  toFrenchSpecialist(specialist: string): string {
    return this.specialistLabelMap[specialist] || specialist;
  }
  toFrenchSymptom(symptom: string): string {
    const normalized = symptom.trim().toLowerCase();
    return this.symptomLabelMap[normalized] || this.replaceUnderscores(symptom);
  }
  getResultSymptoms(result: DiagnosisResult): string[] {
    return result.symptoms_received?.length ? result.symptoms_received : this.state.collectedSymptoms;
  }
  getOtherLikelyCandidates(result: DiagnosisResult): LikelyCandidate[] {
    const primary = (result?.disease || '').trim().toLowerCase();
    const list = Array.isArray(result?.likely_candidates) ? result.likely_candidates : [];
    return list.filter(c => (c.disease || '').trim().toLowerCase() !== primary).slice(0, 3);
  }
  getTopLikelyCandidates(result: DiagnosisResult): LikelyCandidate[] {
    return Array.isArray(result?.likely_candidates) ? result.likely_candidates.slice(0, 3) : [];
  }
  hasDiseaseDescription(result: DiagnosisResult | null): boolean {
    return !!result?.disease_description && result.disease_description.trim().length > 0;
  }
  toggleDiseaseDescription(): void {
    this.isDiseaseDescriptionExpanded = !this.isDiseaseDescriptionExpanded;
    this.cdr.detectChanges();
  }
  getAltDiseaseRevealDelay(index: number): string {
    return `${1.6 + (index * 0.2)}s`;
  }
  getAltRingDelay(index: number): string {
    return `${2.0 + (index * 0.2)}s`;
  }
  getConfidenceBand(confidence: number): string {
    if (confidence >= 70) return 'Elevee';
    if (confidence >= 45) return 'Moyenne';
    return 'Faible';
  }
  getConfidenceAdvice(confidence: number): string {
    if (confidence >= 70) return 'Resultat solide: prenez rendez-vous avec le specialiste recommande.';
    if (confidence >= 45) return 'Resultat probable: ajoutez d\'autres symptomes pour affiner si necessaire.';
    return 'Resultat indicatif: consultez rapidement et completez les symptomes pour une meilleure orientation.';
  }
  getDoctorSpecIcon(specialite: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this.getDoctorSpecRawSvg(specialite));
  }
  getDoctorSpecClass(specialite: string): string {
    if (!specialite) return 'doc-spec-generaliste';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return 'doc-spec-cardio';
    if (s.includes('derm')) return 'doc-spec-dermato';
    if (s.includes('neuro')) return 'doc-spec-neuro';
    if (s.includes('gastro')) return 'doc-spec-gastro';
    if (s.includes('pneumo')) return 'doc-spec-pneumo';
    if (s.includes('endocrin')) return 'doc-spec-endocrino';
    if (s.includes('rhumato')) return 'doc-spec-rhumato';
    if (s.includes('urol')) return 'doc-spec-uro';
    if (s.includes('orl')) return 'doc-spec-orl';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'doc-spec-generaliste';
    return 'doc-spec-generaliste';
  }
  private getDoctorSpecRawSvg(specialite: string): string {
    if (!specialite) return this.getDefaultDoctorSvg();
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    }
    if (s.includes('derm')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;
    }
    if (s.includes('neuro')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;
    }
    if (s.includes('gastro')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3c1.4 1.2 2 3 1.8 5-.2 1.9-1.2 3.2-2.8 4.2-1.4.9-2.2 2.3-2.1 4.2.1 1.8.8 3.2 2.1 4.4"/><path d="M9 5c-1.5 1.2-2.3 2.8-2.3 5 0 2.2 1 3.8 2.7 5"/></svg>`;
    }
    if (s.includes('pneumo')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v6"/><path d="M12 9c-2.8 0-5 2.2-5 5.2V19c0 1.1.9 2 2 2h1.5V13.8"/><path d="M12 9c2.8 0 5 2.2 5 5.2V19c0 1.1-.9 2-2 2h-1.5V13.8"/></svg>`;
    }
    if (s.includes('endocrin')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="12" r="3"/><circle cx="16" cy="12" r="3"/><path d="M11 12h2"/><path d="M12 4v3"/></svg>`;
    }
    if (s.includes('rhumato')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"/><path d="M9 6h6"/><path d="M8 10h8"/><path d="M9 14h6"/><path d="M10 18h4"/></svg>`;
    }
    if (s.includes('urol')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-2.5 2.8-4 5.2-4 8a4 4 0 0 0 8 0c0-2.8-1.5-5.2-4-8z"/><path d="M12 15v6"/></svg>`;
    }
    if (s.includes('orl')) {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4c2 1.5 3 4 3 7 0 4-2 7-5 8"/><path d="M14 7c1 1 1.5 2.5 1.5 4 0 2.5-1 4.5-2.5 5.5"/><path d="M9 10c-1 1-1.2 3-.4 4.2.9 1.5 2.8 2 4.4 1.4"/></svg>`;
    }
    return this.getDefaultDoctorSvg();
  }
  private getDefaultDoctorSvg(): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
  }
  getConfidenceRingOffset(confidence: number): number {
    const clamped = Math.max(0, Math.min(confidence, 100));
    const circumference = 326.73;
    return Number((circumference - (clamped / 100) * circumference).toFixed(2));
  }
  private persistSessionState(): void {
    const payload: PersistedDiagnosticState = {
      messages: this.messages,
      quickReplies: this.quickReplies,
      userInput: this.userInput,
      chatStarted: this.chatStarted,
      state: this.state,
      recommendedDoctors: this.recommendedDoctors,
      activeResult: this.activeResult,
      isResultPanelOpen: this.isResultPanelOpen
    };

    try {
      sessionStorage.setItem(this.STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota/storage availability errors.
    }
  }
  private restoreSessionState(): void {
    try {
      const raw = sessionStorage.getItem(this.STORAGE_KEY);
      if (!raw) return;

      const saved = JSON.parse(raw) as PersistedDiagnosticState;
      this.messages = Array.isArray(saved.messages) ? saved.messages : [];
      this.quickReplies = Array.isArray(saved.quickReplies) ? saved.quickReplies : [];
      this.userInput = typeof saved.userInput === 'string' ? saved.userInput : '';
      this.chatStarted = !!saved.chatStarted;
      this.state = saved.state ?? this.state;
      this.recommendedDoctors = Array.isArray(saved.recommendedDoctors) ? saved.recommendedDoctors : [];
      this.activeResult = saved.activeResult ? this.normalizeDiagnosisResult(saved.activeResult) : null;
      this.isResultPanelOpen = !!saved.isResultPanelOpen && !!this.activeResult;
      this.isRefinementMode = this.state.step === 'refineSymptoms' || this.state.step === 'refineActions';
      this.doctorsLoading = false;
      this.isTyping = false;
      this.cdr.detectChanges();
      this.scrollToBottom();

      // If a saved session has a result, ensure the panel can be reopened reliably.
      if (this.activeResult && this.isResultPanelOpen) {
        this.openUpdatedReportPanel();
      }
    } catch {
      sessionStorage.removeItem(this.STORAGE_KEY);
    }
  }

  private normalizeDiagnosisResult(result: DiagnosisResult): DiagnosisResult {
    const safeCandidatesRaw = (result as any)?.likely_candidates;
    const safeCandidates = Array.isArray(safeCandidatesRaw)
      ? safeCandidatesRaw
          .filter((c: any) => c && typeof c.disease === 'string')
          .map((c: any) => ({
            disease: c.disease,
            confidence: Number(c.confidence ?? 0)
          }))
      : [];

    return {
      ...result,
      confidence: Number((result as any)?.confidence ?? 0),
      confidence_gap: Number((result as any)?.confidence_gap ?? 0),
      symptoms_received: Array.isArray(result?.symptoms_received) ? result.symptoms_received : [],
      likely_candidates: safeCandidates
    };
  }
  scrollToBottom(): void {
    setTimeout(() => { const el = document.getElementById('chatMessages'); if (el) el.scrollTop = el.scrollHeight; }, 50);
  }
  getInitial(nom: string): string { return (nom || 'M').charAt(0).toUpperCase(); }
  getAvatarGradient(nom: string): string {
    const g = ['linear-gradient(135deg,#638eff,#00d4b4)','linear-gradient(135deg,#f093fb,#f5576c)',
                'linear-gradient(135deg,#4facfe,#00f2fe)','linear-gradient(135deg,#43e97b,#38f9d7)',
                'linear-gradient(135deg,#fa709a,#fee140)','linear-gradient(135deg,#a18cd1,#fbc2eb)'];
    return g[(nom?.charCodeAt(0) || 0) % g.length];
  }
}