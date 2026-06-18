import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-password-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './password.component.html',
  styleUrls: ['./password.component.css']
})
export class PasswordFormComponent {
  email: string = '';
  resetToken: string = '';
  newPassword: string = '';
  confirmPassword: string = '';
  mode: 'request' | 'reset' = 'request';
  loading: boolean = false;
  message: string = '';
  messageType: string = '';

  @Output() switchToLogin = new EventEmitter<void>();

  constructor(private http: HttpClient) {}

  onSubmit() {
    this.message = '';

    if (this.mode === 'request') {
      this.sendResetRequest();
      return;
    }

    this.resetPassword();
  }

  private sendResetRequest() {
    if (!this.email) {
      this.message = 'Veuillez entrer votre adresse email.';
      this.messageType = 'error';
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.email)) {
      this.message = 'Format d\'email invalide.';
      this.messageType = 'error';
      return;
    }

    this.loading = true;
    this.http.post<{ message: string; resetToken?: string }>(`${environment.apiUrl}/api/auth/forgot-password`, {
      email: this.email
    }).subscribe({
      next: (response) => {
        this.loading = false;
        this.mode = 'reset';
        this.message = response.message || 'Si ce compte existe, un token de réinitialisation a été généré.';
        this.messageType = 'info';
      },
      error: () => {
        this.loading = false;
        this.message = 'Erreur serveur lors de la demande de réinitialisation.';
        this.messageType = 'error';
      }
    });
  }

  private resetPassword() {
    if (!this.resetToken || !this.newPassword || !this.confirmPassword) {
      this.message = 'Veuillez remplir tous les champs.';
      this.messageType = 'error';
      return;
    }

    if (this.newPassword.length < 6) {
      this.message = 'Le mot de passe doit contenir au moins 6 caracteres.';
      this.messageType = 'error';
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.message = 'Les mots de passe ne correspondent pas.';
      this.messageType = 'error';
      return;
    }

    this.loading = true;
    this.http.post<{ message: string }>(`${environment.apiUrl}/api/auth/reset-password`, {
      token: this.resetToken,
      newPassword: this.newPassword
    }).subscribe({
      next: (response) => {
        this.loading = false;
        this.message = response.message || 'Mot de passe reinitialise avec succes.';
        this.messageType = 'success';
        this.resetToken = '';
        this.newPassword = '';
        this.confirmPassword = '';
        this.mode = 'request';
      },
      error: () => {
        this.loading = false;
        this.message = 'Token invalide/expire ou erreur serveur.';
        this.messageType = 'error';
      }
    });
  }

  switchMode(mode: 'request' | 'reset') {
    this.mode = mode;
    this.message = '';
  }

  goToLogin() {
    this.switchToLogin.emit();
  }
}