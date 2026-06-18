import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-admin-mon-profil',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-mon-profil.html',
  styleUrl: './admin-mon-profil.css'
})
export class AdminMonProfilComponent implements OnInit {
  adminId: string = '';
  profil: any = {};
  editData: any = {};
  editMode = false;

  showPasswordModal = false;
  passwordData = { currentPassword: '', newPassword: '', confirmPassword: '' };
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  showDeleteModal = false;
  deletePassword = '';
  showDeletePassword = false;

  toast: any = null;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private router: Router) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.adminId = user.userId || user.id || user._id || '';
      this.profil = { ...user };
    }
  }

  getInitials(): string {
    return (this.profil?.nom || 'A').split(' ')
      .map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  startEdit() {
    this.editData = { nom: this.profil.nom, telephone: this.profil.telephone };
    this.editMode = true;
  }

  cancelEdit() { this.editMode = false; }

  saveEdit() {
    this.http.put<any>(`http://localhost:8080/api/admin/users/${this.adminId}/edit`, this.editData)
      .subscribe({
        next: (data) => {
          this.profil.nom = data.nom || this.editData.nom;
          this.profil.telephone = data.telephone || this.editData.telephone;
          const userStr = localStorage.getItem('user');
          if (userStr) {
            const user = JSON.parse(userStr);
            user.nom = this.profil.nom;
            user.telephone = this.profil.telephone;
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
    this.http.put(`http://localhost:8080/api/users/${this.adminId}/change-password`, {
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
    this.http.request('DELETE', `http://localhost:8080/api/users/${this.adminId}/delete-self`, {
      body: { password: this.deletePassword },
      responseType: 'text'
    }).subscribe({
      next: () => {
        localStorage.clear();
        this.router.navigate(['/login']);
      },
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
}
