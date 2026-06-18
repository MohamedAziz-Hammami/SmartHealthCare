# 🏥 Smart Healthcare – Guide de Démarrage

Projet PFE – Application de gestion de santé intelligente avec diagnostic IA.

---

## 📁 Structure du projet

```
smart-healthcare-package/
├── smart-healthcare-frontend/   → Application Angular (Interface web)
├── smart-healthcare-backend/    → API REST Spring Boot (Java 17)
└── smart-healthcare-ai-modul/  → Module IA Flask (Diagnostic par symptômes)
```

**Base de données :** MongoDB (s'installe séparément, voir ci-dessous)

---

## 📥 Restauration des Données Existantes (Recommandé)

Pour vous éviter de démarrer avec une base de données vide, nous avons fourni un export complet de nos données de test (utilisateurs, dossiers médicaux, rendez-vous, etc.) situé dans le dossier `db-backup`.

Pour tout importer automatiquement en une seule commande :
```bash
python db_helper.py --import
```
*(Ce script installera automatiquement `pymongo` si nécessaire et importera toutes les collections en quelques secondes).*

---

## ✅ Prérequis – À installer sur le PC

| Outil | Version | Lien |
|---|---|---|
| Node.js | 18 LTS ou + | https://nodejs.org |
| Java JDK | 17 | https://adoptium.net |
| Python | 3.10 ou 3.11 | https://www.python.org/downloads |
| MongoDB | Community 7.x | https://www.mongodb.com/try/download/community |

> ⚠️ Lors de l'installation de Python, cocher **"Add Python to PATH"**
> ⚠️ Lors de l'installation de Node.js, accepter l'installation des outils supplémentaires

---

## 🚀 Démarrage (dans cet ordre !)

### 1️⃣ MongoDB (Base de données)

Après installation, MongoDB démarre automatiquement comme service Windows.
Vérifier qu'il tourne : ouvrir **Services Windows** et chercher "MongoDB Server".

**Restauration des données existantes (Comptes, RDV, Dossiers médicaux, etc.) :**
Nous avons fourni un script pour restaurer la base de données pré-remplie automatiquement. Ouvrez un terminal à la racine du dossier et tapez :
```bash
python db_helper.py --import
```
*(Le script installera automatiquement `pymongo` si nécessaire et importera tout en une seule fois.)*

La base de données `smarthealthcare` sera alors restaurée.

---

### 2️⃣ Module IA – Flask (Port 5000)

```bash
cd smart-healthcare-ai-modul

# Créer l'environnement virtuel (une seule fois)
python -m venv venv
venv\Scripts\activate

# Installer les dépendances (une seule fois)
pip install -r requirements.txt

# Lancer le module IA
python app.py
```

✅ Doit afficher : `Running on http://127.0.0.1:5000`

---

### 3️⃣ Backend – Spring Boot (Port 8080)

```bash
cd smart-healthcare-backend

# Lancer avec le Maven Wrapper inclus (pas besoin d'installer Maven)
mvnw.cmd spring-boot:run
```

✅ Doit afficher : `Started SmartHealthcareApplication on port 8080`

---

### 4️⃣ Frontend – Angular (Port 4200)

```bash
cd smart-healthcare-frontend

# Installer les dépendances (une seule fois)
npm install

# Installer Angular CLI (une seule fois, globalement)
npm install -g @angular/cli

# Lancer l'application
ng serve
```

✅ Ouvrir dans le navigateur : **http://localhost:4200**

---

## 🔌 Ports utilisés

| Service | Port |
|---|---|
| Frontend Angular | 4200 |
| Backend Spring Boot | 8080 |
| Module IA Flask | 5000 |
| MongoDB | 27017 |

---

## 🔑 Fonctionnalités principales

- **Patients** : Inscription, dossier médical, prise de RDV, historique
- **Médecins** : Gestion des consultations, ordonnances, agenda
- **Admin** : Gestion des utilisateurs et statistiques
- **IA** : Diagnostic par symptômes en français (chatbot interactif)

---

## ⚙️ Configuration

Le backend se connecte à MongoDB via `application.properties` :
```
spring.data.mongodb.host=localhost
spring.data.mongodb.port=27017
spring.data.mongodb.database=smarthealthcare
```

Le backend se connecte au module IA via :
```
ai.flask.url=http://localhost:5000
```

*Aucune modification de configuration n'est nécessaire si tout tourne en local.*
