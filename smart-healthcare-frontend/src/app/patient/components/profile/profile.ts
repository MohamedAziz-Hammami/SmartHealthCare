import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.css'
})
export class ProfileComponent implements OnInit {
  patientId: string = '';
  profil: any = {};
  editData: any = {};
  editMode = false;

  // Modals
  showNameConfirmModal = false;
  showGeneralConfirmModal = false;
  pendingEditData: any = null;
  showNameLockedModal = false;

  showPasswordModal = false;
  passwordData = { currentPassword: '', newPassword: '', confirmPassword: '' };
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  showDeleteModal = false;
  deletePassword = '';
  showDeletePassword = false;

  toast: any = null;

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.patientId = user.userId || user.id || user._id || '';
    }
    this.loadProfil();
  }

  loadProfil() {
    if (!this.patientId) return;
    this.http.get<any>(`http://localhost:8080/api/patients/${this.patientId}`)
      .subscribe({
        next: (data) => {
          this.profil = { ...data };
          this.editData = { ...data };
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur profil:', err)
      });
  }

  getInitials(): string {
    return (this.profil.nom || 'PA').split(' ')
      .map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  // ── IDENTITY HELPERS ──

  private parseDate(dateValue: any): Date | null {
    if (!dateValue) return null;
    // Handle Spring Boot [YYYY, MM, DD, HH, mm, ss] format
    if (Array.isArray(dateValue)) {
      return new Date(dateValue[0], dateValue[1] - 1, dateValue[2], dateValue[3] || 0, dateValue[4] || 0);
    }
    // Handle ISO string or timestamp
    const d = new Date(dateValue);
    return isNaN(d.getTime()) ? null : d;
  }

  getDaysSinceLastChange(): number {
    const last = this.parseDate(this.profil.lastIdentityUpdate);
    if (!last) return 999;
    return (new Date().getTime() - last.getTime()) / (1000 * 3600 * 24);
  }

  canEditName(): boolean {
    const count = this.profil.nameChangeCount || 0;
    if (count >= 3) return false;
    if (this.profil.lastIdentityUpdate) {
      return this.getDaysSinceLastChange() >= 90;
    }
    return true;
  }

  getDaysUntilNextChange(): number {
    const diff = this.getDaysSinceLastChange();
    return Math.ceil(Math.max(0, 90 - diff));
  }

  getLastChangeDate(): string {
    const last = this.parseDate(this.profil.lastIdentityUpdate);
    if (!last) return '...';
    return last.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  getNextChangeDate(): string {
    const last = this.parseDate(this.profil.lastIdentityUpdate);
    if (!last) return '';
    const next = new Date(last.getTime() + 90 * 24 * 3600 * 1000);
    return next.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  getRemainingChanges(): number {
    return Math.max(0, 3 - (this.profil.nameChangeCount || 0));
  }

  getIdentityWaitMessage(): string {
    const count = this.profil.nameChangeCount || 0;
    if (count >= 3) return 'Identité verrouillée (3/3)';
    if (this.profil.lastIdentityUpdate) {
      const days = this.getDaysSinceLastChange();
      if (days < 90) return `Disponible dans ${this.getDaysUntilNextChange()} jours`;
    }
    return `${this.getRemainingChanges()} modification${this.getRemainingChanges() > 1 ? 's' : ''} restante${this.getRemainingChanges() > 1 ? 's' : ''}`;
  }

  isNameLocked(): boolean {
    return !this.canEditName();
  }

  isFieldLocked(fieldName: string): boolean {
    if (fieldName === 'groupeSanguin') return !!this.profil.groupeSanguin;
    if (fieldName === 'dateNaissance') return !!this.profil.dateNaissance;
    if (fieldName === 'sexe') return !!this.profil.sexe;
    return false;
  }

  startEdit() {
    this.editData = { ...this.profil };
    this.editMode = true;
  }

  cancelEdit() {
    this.editMode = false;
  }

  requestSave() {
    const nameChanged = this.editData.nom &&
                        this.editData.nom.trim() !== '' &&
                        this.editData.nom !== this.profil.nom;

    if (nameChanged) {
      if (this.canEditName()) {
        this.pendingEditData = { ...this.editData };
        this.showNameConfirmModal = true;
      } else {
        this.showNameLockedModal = true;
      }
    } else {
      // Show general confirmation modal for any other changes
      this.pendingEditData = { ...this.editData };
      this.showGeneralConfirmModal = true;
    }
  }

  confirmGeneralSave() {
    this.showGeneralConfirmModal = false;
    this.executeSave(this.pendingEditData);
    this.pendingEditData = null;
  }

  cancelGeneralSave() {
    this.showGeneralConfirmModal = false;
    this.pendingEditData = null;
  }

  confirmNameChange() {
    this.showNameConfirmModal = false;
    this.executeSave(this.pendingEditData);
    this.pendingEditData = null;
  }

  cancelNameChange() {
    this.showNameConfirmModal = false;
    this.pendingEditData = null;
  }

  closeNameLockedModal() {
    this.showNameLockedModal = false;
    this.editData.nom = this.profil.nom;
  }

  private executeSave(dataToSave: any) {
    this.http.put<any>(`http://localhost:8080/api/patients/${this.patientId}/profil`, dataToSave)
      .subscribe({
        next: (saved) => {
          // Immediately update local state with saved data
          this.profil = { ...saved };
          this.editData = { ...saved };
          
          // Sync localStorage
          const userStr = localStorage.getItem('user');
          if (userStr) {
            const user = JSON.parse(userStr);
            Object.assign(user, saved);
            localStorage.setItem('user', JSON.stringify(user));
          }

          this.editMode = false;
          this.showToast('success', '✅ Profil mis à jour !');
          
          // Re-fetch to be 100% sure we have the latest backend state
          setTimeout(() => this.loadProfil(), 500);
        },
        error: (err) => {
          const msg = this.extractErrorMessage(err, 'Erreur lors de la mise à jour');
          this.showToast('error', '❌ ' + msg);
        }
      });
  }

  private extractErrorMessage(err: any, fallback: string): string {
    if (typeof err?.error === 'string' && err.error.trim()) return err.error;
    if (typeof err?.error?.message === 'string') return err.error.message;
    return fallback;
  }

  showToast(type: string, message: string) {
    this.toast = { type, message };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 4000);
  }

  // Password / Delete methods...
  openPasswordModal() { this.showPasswordModal = true; }
  closePasswordModal() { this.showPasswordModal = false; }
  togglePassword(f: any) { (this as any)['show'+f.charAt(0).toUpperCase()+f.slice(1)] = !(this as any)['show'+f.charAt(0).toUpperCase()+f.slice(1)]; }
  savePassword() { /* ... */ }
  openDeleteModal() { this.showDeleteModal = true; }
  closeDeleteModal() { this.showDeleteModal = false; }
  confirmDelete() { /* ... */ }
}