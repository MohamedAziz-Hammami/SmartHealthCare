import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-mon-profil',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './mon-profil.html',
  styleUrl: './mon-profil.css'
})
export class MonProfilComponent implements OnInit {
  medecinId: string = '';
  editMode: boolean = false;
  toast: any = null;

  showPasswordModal = false;
  passwordData = { currentPassword: '', newPassword: '', confirmPassword: '' };
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  showDeleteModal = false;
  deletePassword = '';
  showDeletePassword = false;

  profil: any = {
    nom: '', email: '', telephone: '',
    specialite: '', anneesExperience: '', adresseCabinet: ''
  };

  editData: any = {};

  constructor(private http: HttpClient, private router: Router, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.medecinId = user.userId || user.id || user._id || '';
      this.profil = {
        nom: (user.nom || '').replace(/^Dr\.\s*/i, '').trim(),
        email: user.email || '',
        telephone: user.telephone || '',
        specialite: user.specialite || '',
        anneesExperience: user.anneesExperience || '',
        adresseCabinet: user.adresseCabinet || ''
      };
    }
    this.loadProfil();
  }

  loadProfil() {
    if (!this.medecinId) return;
    this.http.get<any>(`http://localhost:8080/api/medecins/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          this.profil = {
            nom: (data.nom || '').replace(/^Dr\.\s*/i, '').trim(),
            email: data.email || '',
            telephone: data.telephone || '',
            specialite: data.specialite || '',
            anneesExperience: data.anneesExperience || '',
            adresseCabinet: data.adresseCabinet || ''
          };
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur profil:', err)
      });
  }

  startEdit() {
    this.editData = { ...this.profil };
    this.editMode = true;
  }

  cancelEdit() {
    this.editMode = false;
  }

  saveEdit() {
    this.http.put(`http://localhost:8080/api/medecins/${this.medecinId}/profil`, this.editData)
      .subscribe({
        next: (data: any) => {
          this.profil = {
            nom: (data.nom || '').replace(/^Dr\.\s*/i, '').trim(),
            email: data.email || '',
            telephone: data.telephone || '',
            specialite: data.specialite || '',
            anneesExperience: data.anneesExperience || '',
            adresseCabinet: data.adresseCabinet || ''
          };
          // Update localStorage with new data
          const userStr = localStorage.getItem('user');
          if (userStr) {
            const user = JSON.parse(userStr);
            user.nom = this.profil.nom;
            user.telephone = this.profil.telephone;
            user.specialite = this.profil.specialite;
            user.anneesExperience = this.profil.anneesExperience;
            user.adresseCabinet = this.profil.adresseCabinet;
            localStorage.setItem('user', JSON.stringify(user));
          }
          this.editMode = false;
          this.showToast('success', '✅ Profil mis à jour avec succès !');
          this.cdr.detectChanges();
        },
        error: () => this.showToast('error', '❌ Erreur lors de la mise à jour')
      });
  }

  openPasswordModal() { this.showPasswordModal = true; }
  closePasswordModal() {
    this.showPasswordModal = false;
    this.passwordData = { currentPassword: '', newPassword: '', confirmPassword: '' };
    this.showCurrentPassword = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;
  }

  togglePassword(field: 'current' | 'new' | 'confirm' | 'delete') {
    if (field === 'current') this.showCurrentPassword = !this.showCurrentPassword;
    if (field === 'new') this.showNewPassword = !this.showNewPassword;
    if (field === 'confirm') this.showConfirmPassword = !this.showConfirmPassword;
    if (field === 'delete') this.showDeletePassword = !this.showDeletePassword;
  }

  savePassword() {
    if (!this.passwordData.currentPassword || !this.passwordData.newPassword || !this.passwordData.confirmPassword) {
      this.showToast('error', '❌ Veuillez remplir tous les champs du mot de passe');
      return;
    }
    if (this.passwordData.newPassword !== this.passwordData.confirmPassword) {
      this.showToast('error', '❌ Les nouveaux mots de passe ne correspondent pas');
      return;
    }
    if (this.passwordData.newPassword.length < 6) {
      this.showToast('error', '❌ Le nouveau mot de passe doit contenir au moins 6 caractères');
      return;
    }
    this.http.put(`http://localhost:8080/api/users/${this.medecinId}/change-password`, {
      currentPassword: this.passwordData.currentPassword,
      newPassword: this.passwordData.newPassword
    }, { responseType: 'text' }).subscribe({
      next: () => { this.closePasswordModal(); this.showToast('success', '✅ Mot de passe modifié !'); },
      error: (err) => this.showToast('error', '❌ ' + this.extractErrorMessage(err, 'Mot de passe actuel incorrect'))
    });
  }

  openDeleteModal() { this.showDeleteModal = true; }
  closeDeleteModal() {
    this.showDeleteModal = false;
    this.deletePassword = '';
    this.showDeletePassword = false;
  }

  confirmDelete() {
    this.http.request('DELETE', `http://localhost:8080/api/users/${this.medecinId}/delete-self`, {
      body: { password: this.deletePassword },
      responseType: 'text'
    }).subscribe({
      next: () => { localStorage.clear(); this.router.navigate(['/login']); },
      error: (err) => this.showToast('error', '❌ ' + this.extractErrorMessage(err, 'Mot de passe incorrect'))
    });
  }

  private extractErrorMessage(err: any, fallback: string): string {
    if (typeof err?.error === 'string' && err.error.trim()) return err.error;
    if (typeof err?.error?.message === 'string' && err.error.message.trim()) return err.error.message;
    if (typeof err?.message === 'string' && err.message.trim()) return err.message;
    return fallback;
  }

  showToast(type: string, message: string) {
    this.toast = { type, message };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 3500);
  }

  getInitials(): string {
    return (this.profil.nom || 'DR').split(' ')
      .map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }
}