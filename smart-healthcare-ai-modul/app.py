from flask import Flask, request, jsonify
import json
from flask_cors import CORS
import csv
import joblib
import numpy as np
import os
import unicodedata
import re
import difflib

# ─────────────────────────────────────────────
#  STARTUP
#  Dataset Source: https://www.kaggle.com/datasets/itachi9604/disease-symptom-description-dataset
# ─────────────────────────────────────────────
app = Flask(__name__)
CORS(app)
print("AI Module Initialized. Dataset Source: Kaggle (itachi9604/disease-symptom-description-dataset)")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(BASE_DIR, 'dataset')
SEVERITY_PATH = os.path.join(DATASET_DIR, 'Symptom-severity.csv')
PRECAUTION_PATH = os.path.join(DATASET_DIR, 'symptom_precaution.csv')
DESCRIPTION_PATH = os.path.join(DATASET_DIR, 'symptom_Description.csv')
TRAINING_PATH = os.path.join(DATASET_DIR, 'trainings.csv')

print("Loading AI model...")
model         = joblib.load('models/disease_model.pkl')
symptoms_list = joblib.load('models/symptoms_list.pkl')
print(f"Model loaded — {len(symptoms_list)} symptoms ready.")

# ─────────────────────────────────────────────
#  SPECIALIST MAP
# ─────────────────────────────────────────────
specialist_map = {
    'Common Cold':                    'Médecine Générale',
    'Dengue':                         'Médecine Générale',
    'Typhoid':                        'Médecine Générale',
    'Malaria':                        'Médecine Générale',
    'Allergy':                        'Médecine Générale',
    'Drug Reaction':                  'Médecine Générale',
    'AIDS':                           'Médecine Générale',
    'Chicken pox':                    'Médecine Générale',
    'Heart attack':                   'Cardiologie',
    'Hypertension':                   'Cardiologie',
    'Varicose veins':                 'Cardiologie',
    'Acne':                           'Dermatologie',
    'Psoriasis':                      'Dermatologie',
    'Impetigo':                       'Dermatologie',
    'Fungal infection':               'Dermatologie',
    'Migraine':                       'Neurologie',
    'Paralysis (brain hemorrhage)':   'Neurologie',
    'Hepatitis A':                    'Gastro-entérologie',
    'Hepatitis B':                    'Gastro-entérologie',
    'Hepatitis C':                    'Gastro-entérologie',
    'Hepatitis D':                    'Gastro-entérologie',
    'Hepatitis E':                    'Gastro-entérologie',
    'Alcoholic hepatitis':            'Gastro-entérologie',
    'Jaundice':                       'Gastro-entérologie',
    'Gastroenteritis':                'Gastro-entérologie',
    'GERD':                           'Gastro-entérologie',
    'Chronic cholestasis':            'Gastro-entérologie',
    'Peptic ulcer diseae':            'Gastro-entérologie',
    'Dimorphic hemmorhoids(piles)':   'Gastro-entérologie',
    'Bronchial Asthma':               'Pneumologie',
    'Tuberculosis':                   'Pneumologie',
    'Pneumonia':                      'Pneumologie',
    'Diabetes':                       'Endocrinologie',
    'Hypothyroidism':                 'Endocrinologie',
    'Hyperthyroidism':                'Endocrinologie',
    'Hypoglycemia':                   'Endocrinologie',
    'Arthritis':                      'Rhumatologie',
    'Osteoarthritis':                 'Rhumatologie',
    'Cervical spondylosis':           'Rhumatologie',
    'Paroymsal Positional Vertigo':   'ORL',
    'Urinary tract infection':        'Urologie',
}

def normalize_symptom_key(value: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', (value or '').strip().lower())

def load_symptom_severity(path: str) -> dict:
    weights = {}
    try:
        with open(path, newline='', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            for row in reader:
                symptom = (row.get('Symptom') or '').strip()
                weight = (row.get('weight') or '').strip()
                if not symptom or symptom.lower() == 'prognosis':
                    continue
                try:
                    weights[normalize_symptom_key(symptom)] = float(weight)
                except ValueError:
                    continue
    except FileNotFoundError:
        print(f"WARNING: {path} not found. Falling back to binary weights.")
    return weights

def load_precautions(path: str) -> dict:
    precautions = {}
    try:
        with open(path, newline='', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            for row in reader:
                disease = (row.get('Disease') or '').strip()
                if not disease:
                    continue
                precautions[disease] = [
                    (row.get('Precaution_1') or '').strip(),
                    (row.get('Precaution_2') or '').strip(),
                    (row.get('Precaution_3') or '').strip(),
                    (row.get('Precaution_4') or '').strip(),
                ]
    except FileNotFoundError:
        print(f"WARNING: {path} not found. Precautions endpoint may be limited.")
    return precautions

def load_descriptions(path: str) -> dict:
    descriptions = {}
    try:
        with open(path, newline='', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            for row in reader:
                disease = (row.get('Disease') or '').strip()
                if not disease:
                    continue
                descriptions[disease] = (row.get('Description') or '').strip()
    except FileNotFoundError:
        print(f"WARNING: {path} not found. Disease descriptions may be limited.")
    return descriptions

def resolve_disease_key(disease: str, candidates: set) -> str | None:
    key = (disease or '').strip()
    if not key:
        return None
    if key in candidates:
        return key
    lower = key.lower()
    for candidate in candidates:
        if candidate.lower() == lower:
            return candidate
    return None

def build_disease_symptom_profile(path: str) -> dict:
    profile = {}
    try:
        with open(path, newline='', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            if not reader.fieldnames:
                return {}

            symptom_cols = [c for c in reader.fieldnames if c != 'prognosis']
            disease_counts = {}
            per_disease_counts = {}

            for row in reader:
                disease = (row.get('prognosis') or '').strip()
                if not disease:
                    continue

                disease_counts[disease] = disease_counts.get(disease, 0) + 1
                counts = per_disease_counts.setdefault(disease, {})

                for symptom in symptom_cols:
                    raw = (row.get(symptom) or '').strip()
                    if raw in {'1', '1.0', 'true', 'True'}:
                        counts[symptom] = counts.get(symptom, 0) + 1

            for disease, counts in per_disease_counts.items():
                total = max(1, disease_counts.get(disease, 1))
                ranked = sorted(
                    ((sym, cnt / total) for sym, cnt in counts.items()),
                    key=lambda x: x[1],
                    reverse=True
                )
                profile[disease] = ranked
    except FileNotFoundError:
        print(f"WARNING: {path} not found. Adaptive follow-up ranking disabled.")
    except Exception as e:
        print(f"WARNING: Could not build disease symptom profile: {e}")
    return profile

def symptom_to_followup_question(symptom: str) -> str:
    return f"Avez-vous aussi {symptom.replace('_', ' ')} ?"

def build_symptom_global_prevalence(profile: dict) -> dict:
    accumulator = {}
    disease_count = max(1, len(profile))
    for _, ranked in profile.items():
        for symptom, prevalence in ranked:
            accumulator[symptom] = accumulator.get(symptom, 0.0) + float(prevalence)
    return {sym: total / disease_count for sym, total in accumulator.items()}

symptom_weights = load_symptom_severity(SEVERITY_PATH)
symptom_index = {normalize_symptom_key(s): i for i, s in enumerate(symptoms_list)}
symptom_name_by_key = {normalize_symptom_key(s): s for s in symptoms_list}
precautions_map = load_precautions(PRECAUTION_PATH)
descriptions_map = load_descriptions(DESCRIPTION_PATH)

MEDICATION_MAP_PATH = os.path.join(BASE_DIR, 'disease_medication_map.json')
with open(MEDICATION_MAP_PATH, 'r', encoding='utf-8') as f:
    medication_map = json.load(f)

URGENCY_MAP = {
    'HIGH': ['Heart attack', 'Paralysis (brain hemorrhage)', 'Dengue', 'Tuberculosis', 'AIDS', 'hepatitis A', 'Hepatitis B', 'Hepatitis C', 'Hepatitis D', 'Hepatitis E', 'Alcoholic hepatitis', 'Malaria'],
    'MEDIUM': ['Pneumonia', 'Diabetes ', 'Hypertension ', 'Typhoid', 'Bronchial Asthma', 'Hypoglycemia'],
}

def get_urgency(disease: str) -> str:
    for level, diseases in URGENCY_MAP.items():
        if disease.strip() in [d.strip() for d in diseases]:
            return level
    return 'LOW'

known_diseases = set(precautions_map.keys()) | set(descriptions_map.keys()) | set(specialist_map.keys())
disease_symptom_profile = build_disease_symptom_profile(TRAINING_PATH)
symptom_global_prevalence = build_symptom_global_prevalence(disease_symptom_profile)

# Symptom graph fallback so the assistant can continue asking useful follow-ups
# even when model-discriminative candidates are sparse.
related_symptom_map = {
    'burning_micturition': ['frequency_of_urination', 'continuous_feel_of_urine', 'foul_smell_of urine'],
    'polyuria': ['irregular_sugar_level', 'excessive_hunger', 'weight_loss'],
    'dark_urine': ['cloudy_urine', 'foul_smell_of urine', 'yellowing_of_eyes'],
    'chest_pain': ['palpitations', 'fast_heart_rate', 'breathlessness'],
    'headache': ['dizziness', 'blurred_and_distorted_vision', 'nausea'],
    'cough': ['phlegm', 'breathlessness', 'chest_pain'],
    'fever': ['chills', 'sweating', 'fatigue'],
    'abdominal_pain': ['nausea', 'vomiting', 'loss_of_appetite'],
    'joint_pain': ['swelling_joints', 'movement_stiffness', 'muscle_weakness'],
}

# ─────────────────────────────────────────────
#  FRENCH → ENGLISH SYMPTOM MAP
#  Rules:
#   - Keys are normalized (no accents needed, but fine to include)
#   - Include verb forms, short forms, common misspellings
#   - Longest phrases listed first in logic (sorted by len)
# ─────────────────────────────────────────────
fr_symptom_map = {

    # ── FEVER ──────────────────────────────────────────────────────
    'forte fievre':             'high_fever',
    'haute fievre':             'high_fever',
    'tres fievre':              'high_fever',
    'fievre elevee':            'high_fever',
    'fievre legere':            'mild_fever',
    'fievre moderee':           'mild_fever',
    'un peu fievre':            'mild_fever',
    'fievre':                   'fever',
    'febrile':                  'fever',
    'temperature':              'fever',
    'hyperthermie':             'fever',

    # ── CHILLS / SWEATING ──────────────────────────────────────────
    'sueurs nocturnes':         'sweating',
    'frissons':                 'chills',
    'frisson':                  'chills',
    'grelotte':                 'chills',
    'grelottements':            'chills',
    'transpire':                'sweating',
    'transpiration':            'sweating',
    'sueurs':                   'sweating',
    'sueur':                    'sweating',
    'moite':                    'sweating',
    'deshydratation':           'dehydration',
    'bouche seche':             'dehydration',
    'regard vitreux':           'toxic_look_(typhos)',
    'aspect toxique':           'toxic_look_(typhos)',
    'transfusion':              'receiving_blood_transfusion',
    'injection non sterile':    'receiving_unsterile_injections',

    # ── HEAD / NEURO ───────────────────────────────────────────────
    'mal de tete':              'headache',       # "mal de tête" most common
    'mal a la tete':            'headache',
    'maux de tete':             'headache',
    'douleur tete':             'headache',
    'tete qui fait mal':        'headache',
    'cephalee':                 'headache',
    'migraine':                 'headache',
    'crane':                    'headache',
    'vertiges':                 'dizziness',
    'vertige':                  'dizziness',
    'etourdissements':          'dizziness',
    'etourdissement':           'dizziness',
    'tete qui tourne':          'dizziness',
    'tourne':                   'dizziness',
    'tournis':                  'dizziness',
    'perd equilibre':           'loss_of_balance',
    'perte equilibre':          'loss_of_balance',
    'equilibre':                'loss_of_balance',
    'nuque raide':              'stiff_neck',
    'raideur nuque':            'stiff_neck',
    'nuque':                    'neck_pain',
    'douleur cou':              'neck_pain',
    'mal cou':                  'neck_pain',
    'raideur':                  'stiff_neck',
    'rigidite':                 'stiff_neck',
    'confusion':                'altered_sensorium',
    'confus':                   'altered_sensorium',
    'convulsions':              'altered_sensorium',
    'vision floue':             'blurred_and_distorted_vision',
    'vue floue':                'blurred_and_distorted_vision',
    'flou visuel':              'blurred_and_distorted_vision',
    'brouillard':               'blurred_and_distorted_vision',
    'trouble vision':           'visual_disturbances',
    'yeux rouges':              'redness_of_eyes',
    'conjonctivite':            'redness_of_eyes',
    'larmoiements':             'watering_from_eyes',
    'yeux qui coulent':         'watering_from_eyes',
    'anxiete':                  'restlessness',
    'angoisse':                 'restlessness',
    'insomnie':                 'restlessness',
    'stress':                   'restlessness',
    'irritable':                'irritability',
    'irritabilite':             'irritability',
    'depression':               'depression',
    'deprime':                  'depression',
    'manque concentration':     'lack_of_concentration',
    'concentration difficile':  'lack_of_concentration',
    'du mal a me concentrer':   'lack_of_concentration',
    'elocution difficile':      'slurred_speech',
    'parole difficile':         'slurred_speech',
    'bafouille':                'slurred_speech',
    'cote gauche':              'weakness_of_one_body_side',
    'cote droit':               'weakness_of_one_body_side',
    'moitie corps':             'weakness_of_one_body_side',
    'perte odorat':             'loss_of_smell',
    'ne sent plus':             'loss_of_smell',

    # ── FATIGUE / GENERAL ──────────────────────────────────────────
    'tres fatigue':             'fatigue',
    'epuisement':               'fatigue',
    'epuise':                   'fatigue',
    'fatiguee':                 'fatigue',          # feminine form
    'fatigue':                  'fatigue',
    'fatigant':                 'fatigue',
    'faible':                   'weakness_in_limbs',
    'faiblesse':                'weakness_in_limbs',
    'sans force':               'weakness_in_limbs',
    'faiblesse musculaire':     'muscle_weakness',
    'muscles faibles':          'muscle_weakness',
    'malaise':                  'malaise',
    'pas bien':                 'malaise',

    # ── RESPIRATORY ────────────────────────────────────────────────
    'sang dans crachats':       'blood_in_sputum',
    'crachat avec sang':        'blood_in_sputum',
    'hemoptysie':               'blood_in_sputum',
    'crachats rouilles':        'rusty_sputum',
    'crachat rouille':          'rusty_sputum',
    'toux grasse':              'phlegm',
    'toux avec crachats':       'phlegm',
    'toux seche':               'cough',
    'toux persistante':         'cough',
    'tousse beaucoup':          'cough',
    'tousse':                   'cough',           # verb: "je tousse"
    'toux':                     'cough',
    'crachats':                 'mucoid_sputum',
    'crachat':                  'mucoid_sputum',
    'expectorations':           'mucoid_sputum',
    'mucus':                    'mucoid_sputum',
    'glaires':                  'mucoid_sputum',
    'difficile de respirer':    'breathlessness',
    'du mal a respirer':        'breathlessness',
    'mal a respirer':           'breathlessness',
    'respirer difficilement':   'breathlessness',
    'respiration difficile':    'breathlessness',
    'essoufflement':            'breathlessness',
    'essouffle':                'breathlessness',
    'souffle court':            'breathlessness',
    'manque air':               'breathlessness',
    'sifflements':              'breathlessness',
    'sifflement':               'breathlessness',
    'asthme':                   'breathlessness',
    'dyspnee':                  'breathlessness',
    'nez qui coule':            'runny_nose',
    'rhinorrhee':               'runny_nose',
    'rhume':                    'runny_nose',
    'nez bouche':               'congestion',
    'congestion':               'congestion',
    'eternuements':             'continuous_sneezing',
    'eternue':                  'continuous_sneezing',
    'gorge qui gratte':         'patches_in_throat',
    'mal gorge':                'throat_irritation',
    'mal a la gorge':           'throat_irritation',
    'gorge fait mal':           'throat_irritation',
    'gorge':                    'throat_irritation',
    'aphtes':                   'patches_in_throat',
    'pression sinus':           'sinus_pressure',
    'sinusite':                 'sinus_pressure',

    # ── CHEST / CARDIAC ────────────────────────────────────────────
    'douleur dans la poitrine': 'chest_pain',
    'douleur poitrine':         'chest_pain',
    'mal a la poitrine':        'chest_pain',
    'mal poitrine':             'chest_pain',
    'oppression poitrine':      'chest_pain',
    'oppression thoracique':    'chest_pain',
    'serrement poitrine':       'chest_pain',
    'poitrine':                 'chest_pain',
    'thorax':                   'chest_pain',
    'palpitations':             'palpitations',
    'coeur qui bat vite':       'palpitations',
    'coeur rapide':             'fast_heart_rate',
    'tachycardie':              'fast_heart_rate',
    'veines mollets':           'prominent_veins_on_calf',
    'visage gonfle':            'puffy_face_and_eyes',
    'yeux bouffis':             'puffy_face_and_eyes',
    'thyroide':                 'enlarged_thyroid',
    'cou gonfle':               'enlarged_thyroid',

    # ── DIGESTIVE ──────────────────────────────────────────────────
    'envie de vomir':           'nausea',
    'mal au coeur':             'nausea',           # French expression for nausea
    'nausees':                  'nausea',
    'nausee':                   'nausea',
    'vomissements':             'vomiting',
    'vomissement':              'vomiting',
    'je vomis':                 'vomiting',
    'vomis':                    'vomiting',
    'vomir':                    'vomiting',
    'vomi':                     'vomiting',
    'douleur dans le ventre':   'abdominal_pain',
    'douleur abdominale':       'abdominal_pain',
    'ventre qui fait mal':      'abdominal_pain',
    'mal au ventre':            'abdominal_pain',
    'mal ventre':               'abdominal_pain',
    'douleur ventre':           'abdominal_pain',
    'crampes ventre':           'abdominal_pain',
    'crampes':                  'cramps',
    'crampe':                   'cramps',
    'spasmes':                  'cramps',
    'diarrhee':                 'diarrhoea',
    'selles liquides':          'diarrhoea',
    'selles molles':            'diarrhoea',
    'transit':                  'diarrhoea',
    'constipation':             'constipation',
    'bloque':                   'constipation',
    'brulures estomac':         'acidity',
    'brulure estomac':          'acidity',
    'acidite':                  'acidity',
    'reflux':                   'acidity',
    'aigreurs':                 'acidity',
    'indigestion':              'indigestion',
    'digestion difficile':      'indigestion',
    'mal digere':               'indigestion',
    'saignement estomac':       'stomach_bleeding',
    'saigne estomac':           'stomach_bleeding',
    'ballonnements':            'distention_of_abdomen',
    'ballonnement':             'distention_of_abdomen',
    'ventre gonfle':            'distention_of_abdomen',
    'retention eau':            'fluid_overload',
    'oedeme':                   'fluid_overload',
    'gaz':                      'passage_of_gases',
    'flatulences':              'passage_of_gases',
    'perte appetit':            'loss_of_appetite',
    'pas faim':                 'loss_of_appetite',
    'anorexie':                 'loss_of_appetite',
    'appetit':                  'loss_of_appetite',
    'sang dans selles':         'bloody_stool',
    'selles noires':            'bloody_stool',
    'selles avec sang':         'bloody_stool',
    'douleur rectale':          'pain_in_anal_region',
    'douleur anale':            'pain_in_anal_region',
    'mal anus':                 'pain_in_anal_region',
    'douleur selles':           'pain_during_bowel_movements',
    'mal quand je fais les selles': 'pain_during_bowel_movements',
    'irritation anale':         'irritation_in_anus',
    'irritation anus':          'irritation_in_anus',
    'demangeaison anale':       'irritation_in_anus',
    'hemorrhoides':             'pain_in_anal_region',
    'hemorroïdes':              'pain_in_anal_region',
    'jaunisse':                 'yellowing_of_eyes',
    'yeux jaunes':              'yellowing_of_eyes',
    'peau jaune':               'yellowish_skin',
    'teint jaune':              'yellowish_skin',
    'demangeaisons internes':   'internal_itching',
    'foie':                     'acute_liver_failure',
    'insuffisance hepatique':   'acute_liver_failure',
    'alcool':                   'history_of_alcohol_consumption',
    'boit beaucoup':            'history_of_alcohol_consumption',

    # ── MUSCLES / JOINTS ───────────────────────────────────────────
    'douleurs musculaires':     'muscle_pain',
    'douleur musculaire':       'muscle_pain',
    'courbatures':              'muscle_pain',
    'courbature':               'muscle_pain',
    'muscle douloureux':        'muscle_pain',
    'muscles font mal':         'muscle_pain',
    'douleurs articulaires':    'joint_pain',
    'douleur articulaire':      'joint_pain',
    'mal aux articulations':    'joint_pain',
    'articulations font mal':   'joint_pain',
    'arthrite':                 'joint_pain',
    'arthrose':                 'joint_pain',
    'genou fait mal':           'knee_pain',
    'genoux font mal':          'knee_pain',
    'genou':                    'knee_pain',
    'hanche':                   'hip_joint_pain',
    'douleur dos':              'back_pain',
    'mal au dos':               'back_pain',
    'dos fait mal':             'back_pain',
    'lombalgie':                'back_pain',
    'reins font mal':           'back_pain',
    'douleur reins':            'back_pain',
    'marcher difficile':        'painful_walking',
    'mal marcher':              'painful_walking',
    'boite':                    'painful_walking',
    'boiter':                   'painful_walking',
    'raideur mouvement':        'movement_stiffness',
    'mouvements rigides':       'movement_stiffness',
    'rotation':                 'spinning_movements',
    'tourne dans la tete':      'spinning_movements',
    'instable':                 'unsteadiness',
    'instabilite':              'unsteadiness',
    'gonflement':               'swelling_joints',
    'gonfle':                   'swelling_joints',
    'enfle':                    'swelling_joints',
    'enflure':                  'swelling_joints',

    # ── URINARY ────────────────────────────────────────────────────
    'brulure en urinant':       'burning_micturition',
    'brulures en urinant':      'burning_micturition',
    'ca brule quand j urine':   'burning_micturition',
    'brule urine':              'burning_micturition',
    'brulure urinaire':         'burning_micturition',
    'pipi brule':               'burning_micturition',
    'uriner souvent':           'polyuria',
    'envie uriner':             'frequency_of_urination',
    'urine frequente':          'frequency_of_urination',
    'polyurie':                 'polyuria',
    'urine foncee':             'dark_urine',
    'urines foncees':           'dark_urine',
    'urine rouge':              'dark_urine',
    'sang dans urines':         'dark_urine',
    'hematurie':                'dark_urine',
    'urine trouble':            'cloudy_urine',
    'urine odeur':              'foul_smell_of_urine',
    'urine sent mauvais':       'foul_smell_of_urine',
    'vessie':                   'bladder_discomfort',
    'saignement urinaire':      'spotting_ urination',

    # ── SKIN ───────────────────────────────────────────────────────
    'demangeaisons':            'itching',
    'demangeaison':             'itching',
    'ca gratte':                'itching',
    'gratte':                   'itching',
    'prurit':                   'itching',
    'eruption cutanee':         'skin_rash',
    'eruptions':                'skin_rash',
    'eruption':                 'skin_rash',
    'rougeurs':                 'skin_rash',
    'rougeur':                  'skin_rash',
    'plaques rouges':           'skin_rash',
    'plaques':                  'skin_rash',
    'plaques argentees':        'silver_like_dusting',
    'boutons':                  'skin_rash',
    'bouton':                   'skin_rash',
    'urticaire':                'skin_rash',
    'acne':                     'pus_filled_pimples',
    'pustules':                 'pus_filled_pimples',
    'ampoules':                 'blister',
    'vesicules':                'blister',
    'peau seche':               'skin_peeling',
    'peau pele':                'skin_peeling',
    'peau qui pele':            'skin_peeling',
    'desquamation':             'skin_peeling',
    'ongles cassants':          'brittle_nails',
    'ongles':                   'brittle_nails',
    'ganglions gonfles':        'swollen_lymph_nodes',
    'ganglions':                'swollen_lymph_nodes',
    'taches decolorees':        'dischromic_patches',
    'taches blanches':          'dischromic_patches',
    'ongles avec cavites':      'small_dents_in_nails',
    'croutes jaunes':           'yellow_crust_ooze',
    'nodules peau':             'nodal_skin_eruptions',
    'points noirs':             'blackheads',
    'cicatrices':               'scurring',

    # ── ENDOCRINE / METABOLIC ──────────────────────────────────────
    'soif intense':             'excessive_hunger',
    'tres soif':                'excessive_hunger',
    'soif excessive':           'excessive_hunger',
    'soif':                     'excessive_hunger',
    'faim excessive':           'excessive_hunger',
    'tres faim':                'excessive_hunger',
    'glycemie':                 'irregular_sugar_level',
    'sucre dans le sang':       'irregular_sugar_level',
    'antecedents familiaux':    'family_history',
    'famille diabete':          'family_history',
    'regles irregulières':      'abnormal_menstruation',
    'cycle irregulier':         'abnormal_menstruation',
    'sautes humeur':            'mood_swings',
    'humeur changeante':        'mood_swings',
    'prise de poids':           'weight_gain',
    'grossi':                   'weight_gain',
    'obesite':                  'obesity',
    'grossir':                  'obesity',
    'grossissement':            'obesity',
    'perte de poids':           'weight_loss',
    'maigrir':                  'weight_loss',
    'amaigrissement':           'weight_loss',
    'poids':                    'weight_loss',
    'mains froides':            'cold_hands_and_feets',
    'pieds froids':             'cold_hands_and_feets',
    'extremites froides':       'cold_hands_and_feets',
    'froid tout le temps':      'cold_hands_and_feets',
    'uriner beaucoup':          'polyuria',
    'urination frequente':      'polyuria',
    'urines jaunes': 'yellow_urine',
    'urine de couleur jaune': 'yellow_urine',
    'veines gonflees': 'swollen_blood_vessels',
    'varices': 'swollen_blood_vessels',
    'ventre gonfle': 'distended_abdomen',
    'abdomen gonfle': 'distended_abdomen',
    'ventre ballonne': 'distended_abdomen',
    'consommation alcool': 'history_of_alcohol_consumption',
    'je bois beaucoup': 'history_of_alcohol_consumption',
    'buveur': 'history_of_alcohol_consumption',
    'ganglions gonfles': 'enlarged_thyroid',
    'thyroide gonflée': 'enlarged_thyroid',
    'cou gonfle': 'enlarged_thyroid',
    'ongles cassants': 'brittle_nails',
    'ongles qui cassent': 'brittle_nails',
    'gonflement des jambes': 'swollen_legs',
    'jambes enflees': 'swollen_legs',
    'chevilles gonflees': 'swollen_legs',
    'ecoulement du nez': 'runny_nose',
    'nez qui coule': 'runny_nose',
    'mucus nasal': 'runny_nose',
    'douleur dans le bas du dos': 'back_pain',
    'mal aux reins': 'back_pain',
    'douleur lombaire': 'back_pain',
    'taches sur la peau': 'skin_rash',
    'eruption cutanee': 'skin_rash',
    'boutons': 'skin_rash',
    'yeux jaunes': 'yellowing_of_eyes',
    'blanc des yeux jaune': 'yellowing_of_eyes',
    'transpiration excessive': 'sweating',
    'sueurs froides': 'sweating',
    'rougeur autour du nez': 'red_sore_around_nose',
    'plaies autour du nez': 'red_sore_around_nose',
    'selles noires': 'blackheads',
}

# ─────────────────────────────────────────────
#  NORMALIZE helper
# ─────────────────────────────────────────────
def normalize(text: str) -> str:
    # Normalize all apostrophe variants (', ', `, ʼ) to a space
    text = re.sub(r"[''`\u2019\u2018\u02BC\u0060]", " ", text)
    # Strip accents
    text = unicodedata.normalize('NFD', text).encode('ascii', 'ignore').decode('utf-8')
    # Lowercase + collapse whitespace
    return re.sub(r'\s+', ' ', text.lower().strip())

normalized_phrase_pairs = [
    (normalize(phrase), symptom)
    for phrase, symptom in fr_symptom_map.items()
]

# ─────────────────────────────────────────────
#  SYMPTOM EXTRACTION — smart substring match
# ─────────────────────────────────────────────
def extract_symptoms_from_french(text: str) -> list:
    norm_text = normalize(text)
    found = []
    found_set = set()
    # Longest phrases first to avoid partial-match override
    for norm_phrase, symptom in sorted(normalized_phrase_pairs, key=lambda x: len(x[0]), reverse=True):
        if norm_phrase in norm_text:
            if symptom not in found_set:
                found.append(symptom)
                found_set.add(symptom)

    # Fuzzy fallback for typos and malformed input.
    words = [w for w in norm_text.split(' ') if w]
    windows = set()
    for size in (1, 2, 3):
        for i in range(0, max(0, len(words) - size + 1)):
            windows.add(' '.join(words[i:i + size]))

    for window in windows:
        if len(window) < 4:
            continue
        for norm_phrase, symptom in normalized_phrase_pairs:
            if symptom in found_set:
                continue
            if len(norm_phrase) < 4:
                continue
            ratio = difflib.SequenceMatcher(None, window, norm_phrase).ratio()
            threshold = 0.75 if len(norm_phrase.split()) == 1 else 0.90
            if ratio >= threshold:
                found.append(symptom)
                found_set.add(symptom)
                break
    return found

# ─────────────────────────────────────────────
#  VECTOR BUILDER
# ─────────────────────────────────────────────
def symptoms_to_vector(symptom_names: list) -> np.ndarray:
    vector = np.zeros(len(symptoms_list))
    for symptom in symptom_names:
        key = normalize_symptom_key(symptom)
        idx = symptom_index.get(key)
        if idx is not None:
            weight = symptom_weights.get(key, 1)
            vector[idx] = weight
    return vector.reshape(1, -1)

def compute_marginal_followups(vector: np.ndarray, current_probs: np.ndarray, top_disease_idx: int, symptom_weights: dict, symptoms_list: list, already_present: set) -> list:
    scored = []
    if vector is None or current_probs is None or top_disease_idx is None:
        return scored

    current_top_conf = float(current_probs[top_disease_idx])
    
    # Vectorize the iterations!
    candidate_vectors = []
    valid_symptoms = []
    
    for feature_idx, symptom_name in enumerate(symptoms_list):
        key = normalize_symptom_key(symptom_name)
        if key in already_present:
            continue
            
        candidate_vec = np.array(vector, copy=True)
        candidate_vec[0, feature_idx] = float(symptom_weights.get(key, 1.0))
        candidate_vectors.append(candidate_vec[0])
        valid_symptoms.append(symptom_name)
        
    if not candidate_vectors:
        return []
        
    candidates_matrix = np.vstack(candidate_vectors)
    new_probs_matrix = model.predict_proba(candidates_matrix)
    
    for i, symptom_name in enumerate(valid_symptoms):
        score = float(new_probs_matrix[i, top_disease_idx] - current_top_conf)
        if score > 0:
            scored.append((symptom_name, score))

    scored.sort(key=lambda x: x[1], reverse=True)
    top_scored = scored[:5]
    print(f"[marginal_followups] top_disease_idx={top_disease_idx} candidates={len(top_scored)}")
    return top_scored

def is_target_reached(confidence: float, confidence_gap: float) -> bool:
    return confidence >= 75.0 or (confidence >= 62.0 and confidence_gap >= 45.0)

def top_candidates_and_followups(symptoms_input: list, vector: np.ndarray, probabilities: np.ndarray, max_candidates: int = 3, max_questions: int = 5) -> tuple[list, list, list]:
    candidates = []
    followups = []
    mismatch_questions = []
    if probabilities is None or len(probabilities) == 0:
        return candidates, followups, mismatch_questions

    ranked_idx = np.argsort(probabilities)[::-1][:max_candidates]
    present = {normalize_symptom_key(s) for s in symptoms_input}

    for idx in ranked_idx:
        disease = str(model.classes_[idx])
        conf = round(float(probabilities[idx]) * 100, 1)
        candidates.append({'disease': disease, 'confidence': conf})

    top_disease_idx = int(ranked_idx[0]) if len(ranked_idx) > 0 else None
    marginal = compute_marginal_followups(vector, probabilities, top_disease_idx, symptom_weights, symptoms_list, present)
    for symptom, score in marginal[:max_questions]:
        followups.append({
            'symptom': symptom,
            'question': symptom_to_followup_question(symptom),
            'score': round(float(score), 4),
            'mode': 'explore'
        })

    # Fallback only when marginal simulation cannot propose useful candidates.
    if len(followups) == 0:
        used = {normalize_symptom_key(item['symptom']) for item in followups}
        present = {normalize_symptom_key(s) for s in symptoms_input}
        for symptom in symptoms_input:
            key = normalize_symptom_key(symptom)
            for related in related_symptom_map.get(key, []):
                r_key = normalize_symptom_key(related)
                if r_key in used or r_key in present:
                    continue
                canonical = symptom_name_by_key.get(r_key, related)
                followups.append({
                    'symptom': canonical,
                    'question': symptom_to_followup_question(canonical),
                    'score': 0.01,
                    'mode': 'explore'
                })
                used.add(r_key)
                if len(followups) >= max_questions:
                    break
            if len(followups) >= max_questions:
                break

    # Contradiction check: when an already-selected symptom is unlikely for top disease,
    # ask user to confirm it before keeping it in the final vector.
    top_disease = str(model.classes_[ranked_idx[0]]) if len(ranked_idx) > 0 else None
    if top_disease:
        top_profile = dict(disease_symptom_profile.get(top_disease, []))
        alt_diseases = [str(model.classes_[i]) for i in ranked_idx[1:]]

        scored_mismatch = []
        for symptom in symptoms_input:
            key = normalize_symptom_key(symptom)
            canonical = symptom_name_by_key.get(key, symptom)
            top_prev = float(top_profile.get(canonical, 0.0))
            if top_prev >= 0.22:
                continue

            alt_prev = 0.0
            for alt in alt_diseases:
                alt_prev = max(alt_prev, float(dict(disease_symptom_profile.get(alt, [])).get(canonical, 0.0)))

            score = (alt_prev - top_prev)
            if score > 0.08:
                scored_mismatch.append((canonical, score))

        for symptom, score in sorted(scored_mismatch, key=lambda x: x[1], reverse=True)[:3]:
            mismatch_questions.append({
                'symptom': symptom,
                'question': f"Pour confirmer, êtes-vous sûr(e) d'avoir {symptom.replace('_', ' ')} ?",
                'score': round(float(score), 4),
                'mode': 'confirm'
            })

    return candidates, followups, mismatch_questions

# ─────────────────────────────────────────────
#  ROUTES
# ─────────────────────────────────────────────
@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'model': 'Random Forest', 'symptoms': len(symptoms_list)})

@app.route('/symptoms', methods=['GET'])
def get_symptoms():
    return jsonify({'symptoms': symptoms_list, 'count': len(symptoms_list)})

@app.route('/predict', methods=['POST'])
def predict():
    try:
        data = request.get_json()
        if not data or 'symptoms' not in data:
            return jsonify({'error': 'Missing symptoms field'}), 400
        symptoms_input = data['symptoms']
        if not isinstance(symptoms_input, list) or len(symptoms_input) == 0:
            return jsonify({'error': 'symptoms must be a non-empty list'}), 400

        vector        = symptoms_to_vector(symptoms_input)
        prediction    = model.predict(vector)[0]
        probabilities = model.predict_proba(vector)[0]
        confidence    = round(float(np.max(probabilities)) * 100, 1)
        specialist    = specialist_map.get(prediction.strip(), 'Médecine Générale')
        candidates, followups, mismatch_questions = top_candidates_and_followups(symptoms_input, vector, probabilities)
        sorted_probs = np.sort(probabilities)[::-1]
        confidence_gap = round(float((sorted_probs[0] - (sorted_probs[1] if len(sorted_probs) > 1 else 0.0)) * 100), 1)
        target_reached = is_target_reached(confidence, confidence_gap)

        return jsonify({
            'disease':           prediction,
            'disease_description': descriptions_map.get(prediction.strip(), ''),
            'confidence':        confidence,
            'confidence_gap':    confidence_gap,
            'needs_clarification': not target_reached,
            'specialist':        specialist,
            'symptoms_received': symptoms_input,
            'likely_candidates': candidates,
            'follow_up_questions': followups,
            'mismatch_questions': mismatch_questions
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

def parse_duration_fr(text):
    if 'semaine' in text or '7 jour' in text: return 'week'
    if 'mois' in text: return 'month'
    if 'hier' in text or '24h' in text: return 'day'
    if 'heure' in text: return 'hours'
    if re.search(r'\b[23]\b', text) and 'jour' in text: return 'days'
    return None

synonym_map = {
    'mal au ventre': 'douleur abdominale',
    'mal au bide': 'douleur abdominale',
    'j ai chaud': 'forte fievre',
    'brulure pipi': 'brulure en urinant',
    'la tete qui tourne': 'vertiges',
    'je vomis': 'envie de vomir',
    'nez qui coule': 'ecoulement nasal',
    'gorge qui gratte': 'mal de gorge',
    'du mal a respirer': 'essoufflement',
    'respiration difficile': 'essoufflement',
    'yeux qui piquent': 'demangeaisons',
}

def expand_synonyms(text: str) -> str:
    norm = normalize(text)
    for synonym, canonical in synonym_map.items():
        if synonym in norm:
            norm = norm.replace(synonym, canonical)
    return norm

@app.route('/predict-from-french', methods=['POST'])
def predict_from_french():
    try:
        data = request.get_json()
        if not data or 'text' not in data:
            return jsonify({'error': 'Missing text field'}), 400

        raw_text = data.get('text', '').strip().lower()
        current_step = data.get('current_step', 'symptoms')

        if current_step == 'duration':
            duration = parse_duration_fr(raw_text)
            return jsonify({'intent': 'duration', 'value': duration, 'recognized': duration is not None})

        affirmations = ['oui','yes','bien sur','effectivement','exact','tout a fait']
        negations = ['non','no','pas vraiment','jamais','aucun','pas du tout']
        if any(w in raw_text for w in affirmations):
            return jsonify({'intent': 'yes', 'disease': None, 'detected_symptoms': []})
        if any(w in raw_text for w in negations):
            return jsonify({'intent': 'no', 'disease': None, 'detected_symptoms': []})

        french_text = expand_synonyms(raw_text)
        detected_symptoms = extract_symptoms_from_french(french_text)

        if len(detected_symptoms) == 0:
            norm_input = normalize(french_text)
            suggestions = difflib.get_close_matches(
                norm_input,
                [normalize(p) for p in fr_symptom_map.keys()],
                n=3,
                cutoff=0.4
            )
            return jsonify({
                'disease': None,
                'confidence': 0,
                'detected_symptoms': [],
                'suggestions': suggestions,
                'message': 'Aucun symptome reconnu.'
            })

        vector        = symptoms_to_vector(detected_symptoms)
        prediction    = model.predict(vector)[0]
        probabilities = model.predict_proba(vector)[0]
        confidence    = round(float(np.max(probabilities)) * 100, 1)
        specialist    = specialist_map.get(prediction.strip(), 'Médecine Générale')
        candidates, followups, mismatch_questions = top_candidates_and_followups(detected_symptoms, vector, probabilities)
        sorted_probs = np.sort(probabilities)[::-1]
        confidence_gap = round(float((sorted_probs[0] - (sorted_probs[1] if len(sorted_probs) > 1 else 0.0)) * 100), 1)
        target_reached = is_target_reached(confidence, confidence_gap)

        return jsonify({
            'disease':           prediction,
            'disease_description': descriptions_map.get(prediction.strip(), ''),
            'confidence':        confidence,
            'confidence_gap':    confidence_gap,
            'needs_clarification': not target_reached,
            'specialist':        specialist,
            'detected_symptoms': detected_symptoms,
            'likely_candidates': candidates,
            'follow_up_questions': followups,
            'mismatch_questions': mismatch_questions,
            'message':           'success'
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/suggest-precautions', methods=['POST'])
def suggest_precautions():
    data = request.get_json()
    if not data or 'disease' not in data:
        return jsonify({'error': 'Missing disease field'}), 400

    disease_raw = data.get('disease', '')
    resolved = resolve_disease_key(disease_raw, known_diseases)
    if not resolved:
        return jsonify({'error': f"Disease '{disease_raw}' not found"}), 404

    precautions = precautions_map.get(resolved, [])
    description = descriptions_map.get(resolved, '')
    specialist = specialist_map.get(resolved.strip(), 'Médecine Générale')

    return jsonify({
        'disease': resolved.strip(),
        'description': description,
        'precautions': precautions,
        'specialist': specialist
    })

@app.route('/suggest-prescription', methods=['POST'])
def suggest_prescription():
    data = request.get_json()
    if not data or 'disease' not in data:
        return jsonify({'error': 'Missing disease field'}), 400

    disease_raw = (data.get('disease') or '').strip()
    entry = medication_map.get(disease_raw)

    if not entry:
        # Try case-insensitive match
        for key in medication_map:
            if key.strip().lower() == disease_raw.lower():
                entry = medication_map[key]
                disease_raw = key
                break

    if not entry:
        return jsonify({'error': f"No prescription data found for '{disease_raw}'"}), 404

    precautions_raw = entry.get('precautions', '')
    precautions_list = [p.strip() for p in precautions_raw.split('|') if p.strip()]

    return jsonify({
        'disease': disease_raw,
        'urgency': get_urgency(disease_raw),
        'medications': entry.get('medications', []),
        'precautions': precautions_list
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)