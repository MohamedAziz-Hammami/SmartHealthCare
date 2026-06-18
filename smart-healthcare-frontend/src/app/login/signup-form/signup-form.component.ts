import { Component, Output, EventEmitter, ViewEncapsulation, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-signup-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './signup-form.component.html',
  styleUrls: ['./signup-form.component.css'],
  encapsulation: ViewEncapsulation.None
})
export class SignupFormComponent implements OnInit {
  name: string = '';
  email: string = '';
  password: string = '';
  passwordConfirm: string = '';
  phone: string = '';
  dateNaissance: string = '';
  age: string = '—';
  ageNumber: number = 0;
  sexe: string = '';
  role: string = '';
  adressePatient: string = '';
  groupeSanguin: string = '';
  specialite: string = '';
  experience: number | null = null;
  adresseMedecin: string = '';
  file: File | null = null;
  fileName: string = '';
  uploadingFile: boolean = false;
  documentUrl: string = '';
  showPassword: boolean = false;
  showPasswordConfirm: boolean = false;
  passwordStrength: string = '';
  message: string = '';
  messageType: string = '';
  isLoading: boolean = false;
  readonly CLOUD_NAME = 'ds5bzalt5';
  readonly UPLOAD_PRESET = 'TEST111';
  specialites: string[] = [];
  @Output() switchToLogin = new EventEmitter<void>();
  constructor(private router: Router, private http: HttpClient) {}

  ngOnInit() {
    this.loadSpecialites();
  }

  loadSpecialites() {
    this.http.get<any[]>('http://localhost:8080/api/admin/specialties').subscribe({
      next: (data) => {
        this.specialites = (data || []).map((s: any) => s.name || s).filter((n: any) => !!n);
        if (this.specialites.length === 0) this.setDefaultSpecialites();
      },
      error: () => this.setDefaultSpecialites()
    });
  }

  setDefaultSpecialites() {
    this.specialites = [
      'Cardiologie','Dermatologie','Gastro-entérologie','Médecine générale',
      'Neurologie','Ophtalmologie','Orthopédie','Pédiatrie','Psychiatrie',
      'Rhumatologie','Urologie','ORL','Gynécologie',
      'Endocrinologie','Pneumologie','Dentiste'
    ].sort();
  }

  getExperienceLabel(): string {
    const y = this.experience ?? 0;
    if (y <= 0) return '';
    return "ans d'expérience";
  }

  getExperienceClass(): string {
    const y = this.experience ?? 0;
    if (y <= 0)  return '';
    if (y >= 20) return 'tier-legend';
    if (y >= 15) return 'tier-master';
    if (y >= 10) return 'tier-gold';
    if (y >= 6)  return 'tier-expert';
    if (y >= 3)  return 'tier-confirm';
    return 'tier-debut';
  }

  togglePassword(field: string) {
    if (field === 'password') { this.showPassword = !this.showPassword; }
    else { this.showPasswordConfirm = !this.showPasswordConfirm; }
  }
  checkPasswordStrength() {
    const password = this.password;
    if (password.length === 0) { this.passwordStrength = ''; return; }
    let strength = 0;
    if (password.length >= 8) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;
    if (strength <= 1) this.passwordStrength = 'weak';
    else if (strength <= 3) this.passwordStrength = 'medium';
    else this.passwordStrength = 'strong';
  }
  calculateAge() {
    if (!this.dateNaissance) { this.age = '—'; this.ageNumber = 0; return; }
    const birthDate = new Date(this.dateNaissance);
    const today = new Date();
    let calculatedAge = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) { calculatedAge--; }
    this.ageNumber = calculatedAge;
    this.age = calculatedAge + ' ans';
  }
  isAgeValid(): boolean { return this.ageNumber >= 18 && this.ageNumber > 0; }
  showAgeError(): boolean { return this.dateNaissance !== '' && this.ageNumber < 18; }
  formatPhone() {
    let value = this.phone.replace(/\D/g, '');
    if (value.startsWith('216')) value = value.substring(3);
    if (value.length <= 2) this.phone = value ? '+216 ' + value : '';
    else if (value.length <= 5) this.phone = '+216 ' + value.slice(0,2) + ' ' + value.slice(2);
    else this.phone = '+216 ' + value.slice(0,2) + ' ' + value.slice(2,5) + ' ' + value.slice(5,8);
  }
  passwordsMatch(): boolean { return this.password === this.passwordConfirm && this.passwordConfirm.length > 0; }
  onFileChange(event: any) {
    if (event.target.files.length > 0) {
      const selectedFile = event.target.files[0];
      const allowed = ['application/pdf','image/jpeg','image/png','image/jpg'];
      if (!allowed.includes(selectedFile.type)) { this.message = 'Format: PDF, JPG, PNG uniquement.'; this.messageType = 'error'; return; }
      if (selectedFile.size > 5*1024*1024) { this.message = 'Fichier max 5MB.'; this.messageType = 'error'; return; }
      this.file = selectedFile; this.fileName = selectedFile.name; this.message = '';
    }
  }
  uploadToCloudinary(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.file) { resolve(''); return; }
      this.uploadingFile = true;
      const formData = new FormData();
      formData.append('file', this.file);
      formData.append('upload_preset', this.UPLOAD_PRESET);
      formData.append('folder', 'smart-healthcare-docs');
      const resourceType = this.file.type === 'application/pdf' ? 'raw' : 'image';
      this.http.post<any>('https://api.cloudinary.com/v1_1/' + this.CLOUD_NAME + '/' + resourceType + '/upload', formData)
        .pipe(timeout(45000))
        .subscribe({
        next: (r) => { this.uploadingFile = false; resolve(r.secure_url); },
        error: (e) => { this.uploadingFile = false; reject(e); }
      });
    });
  }
  async onRegister() {
    this.message = '';
    if (!this.name||!this.email||!this.phone||!this.password||!this.passwordConfirm||!this.role) { this.message='Remplir tous les champs.'; this.messageType='error'; return; }
    const re=/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!re.test(this.password)) { this.message='Mot de passe invalide (8 car., maj., chiffre, special).'; this.messageType='error'; return; }
    if (this.password!==this.passwordConfirm) { this.message='Mots de passe differents.'; this.messageType='error'; return; }
    if (!this.dateNaissance||!this.sexe) { this.message='Date naissance et sexe requis.'; this.messageType='error'; return; }
    if (this.ageNumber<18) { this.message='Vous devez avoir 18 ans minimum.'; this.messageType='error'; return; }
    if (this.role==='patient'&&(!this.adressePatient||!this.groupeSanguin)) { this.message='Adresse et groupe sanguin requis.'; this.messageType='error'; return; }
    if (this.role==='medecin'&&(!this.specialite||!this.experience||!this.adresseMedecin)) { this.message='Tous les champs medecin requis.'; this.messageType='error'; return; }
    if (this.role==='medecin'&&!this.file) { this.message='Document professionnel requis.'; this.messageType='error'; return; }
    let documentUrl='';
    if (this.role==='medecin'&&this.file) { try { documentUrl=await this.uploadToCloudinary(); } catch(e) { this.isLoading=false; this.message='Erreur upload document.'; this.messageType='error'; return; } }
    this.isLoading=true;
    const d: any = { nom:this.name, email:this.email, motDePasse:this.password, telephone:this.phone, sexe:this.sexe, dateNaissance:this.dateNaissance, role:this.role.toUpperCase(), statut:this.role==='medecin'?'EN_ATTENTE':'ACTIF' };
    if (this.role==='patient') { d.adresse=this.adressePatient; d.groupeSanguin=this.groupeSanguin; }
    if (this.role==='medecin') { d.specialite=this.specialite; d.anneesExperience=this.experience; d.adresseCabinet=this.adresseMedecin; d.documentProfessionnel=documentUrl; }
    this.http.post<any>('http://localhost:8080/api/auth/register',d)
      .pipe(timeout(30000))
      .subscribe({
      next:(r)=>{ this.isLoading=false; if(r.success){ if(r.role==='PATIENT'){ localStorage.setItem('user',JSON.stringify({userId:r.userId,nom:r.nom,email:r.email,telephone:r.telephone,role:r.role,statut:r.statut,dateNaissance:r.dateNaissance,sexe:r.sexe,adresse:r.adresse,groupeSanguin:r.groupeSanguin,token:r.token||''})); if(r.token){ localStorage.setItem('token', r.token); } else { localStorage.removeItem('token'); } this.message='Compte cree! Bienvenue '+r.nom; this.messageType='success'; } else if(r.role==='MEDECIN'){ this.message='Demande envoyee avec succes. Votre compte est en attente de validation (24 a 48h).'; this.messageType='pending'; sessionStorage.setItem('authNotice', 'Votre compte medecin a ete cree et est actuellement en attente de validation par l\'administration (delai estime: 24 a 48 heures).'); } setTimeout(()=>{ this.resetForm(); this.switchToLogin.emit(); },3000); } else { this.message=r.message; this.messageType='error'; } },
      error:(e)=>{ this.isLoading=false; this.message=e.error?.message||'Erreur inscription.'; this.messageType='error'; }
    });
  }
  resetForm() {
    this.name=''; this.email=''; this.password=''; this.passwordConfirm=''; this.phone='';
    this.dateNaissance=''; this.age='—'; this.ageNumber=0; this.sexe=''; this.role='';
    this.adressePatient=''; this.groupeSanguin=''; this.specialite=''; this.experience=null;
    this.adresseMedecin=''; this.file=null; this.fileName=''; this.documentUrl='';
    this.passwordStrength=''; this.message='';
  }
  goToLogin() { this.switchToLogin.emit(); }
}