import os
import re
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score

TRAINING_PATH = 'dataset/trainings.csv'
TESTING_PATH  = 'dataset/testing.csv'
SEVERITY_PATH = 'dataset/Symptom-severity.csv'
MODELS_DIR    = 'models'
MODEL_PATH    = os.path.join(MODELS_DIR, 'disease_model.pkl')
SYMPTOMS_PATH = os.path.join(MODELS_DIR, 'symptoms_list.pkl')

def normalize_symptom_key(value: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', (value or '').strip().lower())

def load_symptom_weights(path: str) -> dict:
    df = pd.read_csv(path)
    df.columns = [c.strip() for c in df.columns]
    weights = {}
    for _, row in df.iterrows():
        symptom = str(row.get('Symptom', '')).strip()
        if not symptom or symptom.lower() == 'prognosis':
            continue
        try:
            weight = float(row.get('weight'))
        except (TypeError, ValueError):
            continue
        weights[normalize_symptom_key(symptom)] = weight
    return weights

def apply_severity_weights(X: pd.DataFrame, weights: dict) -> pd.DataFrame:
    X_weighted = X.copy()
    for col in X_weighted.columns:
        key = normalize_symptom_key(col)
        weight = weights.get(key, 1.0)
        X_weighted[col] = X_weighted[col].fillna(0).astype(float) * weight
    return X_weighted

print("Loading datasets...")
df_train = pd.read_csv(TRAINING_PATH)
df_train = df_train.loc[:, ~df_train.columns.str.contains('^Unnamed')]

target_col = 'prognosis'
X_train_raw = df_train.drop(columns=[target_col])
y_train = df_train[target_col]

symptoms_list = list(X_train_raw.columns)
print(f"Symptoms: {len(symptoms_list)}, Diseases: {len(y_train.unique())}")

print("Loading symptom severity weights...")
symptom_weights = load_symptom_weights(SEVERITY_PATH)

print("Applying severity weights to training data...")
X_train = apply_severity_weights(X_train_raw, symptom_weights)

print("Training Random Forest (this may take a moment)...")
model = RandomForestClassifier(
    n_estimators=500,
    max_depth=20,
    min_samples_leaf=1,
    random_state=42,
    n_jobs=-1
)
model.fit(X_train, y_train)

if os.path.exists(TESTING_PATH):
    print("Evaluating on held-out testing.csv...")
    df_test = pd.read_csv(TESTING_PATH)
    df_test = df_test.loc[:, ~df_test.columns.str.contains('^Unnamed')]
    X_test_raw = df_test.drop(columns=[target_col])
    y_test = df_test[target_col]

    X_test_raw = X_test_raw.reindex(columns=symptoms_list, fill_value=0)
    X_test = apply_severity_weights(X_test_raw, symptom_weights)

    acc = accuracy_score(y_test, model.predict(X_test))
    print(f"Accuracy (held-out testing.csv): {acc * 100:.2f}%")

    print("\nSample confidence scores:")
    sample_proba = model.predict_proba(X_test[:5])
    for i, proba in enumerate(sample_proba):
        conf = round(float(np.max(proba)) * 100, 1)
        pred = model.predict(X_test[i:i+1])[0]
        print(f"  Sample {i+1}: {pred} -> {conf}%")
else:
    print("WARNING: testing.csv not found, skipping held-out evaluation.")

os.makedirs(MODELS_DIR, exist_ok=True)
joblib.dump(model, MODEL_PATH)
joblib.dump(symptoms_list, SYMPTOMS_PATH)
print("\nDone! Restart Flask now.")