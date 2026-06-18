import { Component, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginFormComponent } from './login-form/login-form.component';
import { SignupFormComponent } from './signup-form/signup-form.component';
import { PasswordFormComponent } from './password-form/password.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, LoginFormComponent, SignupFormComponent, PasswordFormComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.css'],
  encapsulation: ViewEncapsulation.None  // THIS IS THE KEY FIX!
})
export class LoginComponent {
  activeTab: 'login' | 'signup' | 'forgot' = 'login';

  switchTab(tab: 'login' | 'signup' | 'forgot') {
    this.activeTab = tab;
  }
}