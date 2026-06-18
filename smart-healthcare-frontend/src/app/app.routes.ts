import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { PatientDashboardComponent } from './patient/patient-dashboard/patient-dashboard';
import { MedecinDashboardComponent } from './medecin/medecin-dashboard/medecin-dashboard';
import { AdminDashboardComponent } from './admin/admin-dashboard/admin-dashboard';
import { authGuard } from './guards/auth.guard';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  { path: '',        redirectTo: '/login', pathMatch: 'full' },
  { path: 'login',   component: LoginComponent },
  {
    path: 'patient',
    component: PatientDashboardComponent,
    canActivate: [authGuard, roleGuard],
    data: { roles: ['PATIENT'] }
  },
  {
    path: 'medecin',
    component: MedecinDashboardComponent,
    canActivate: [authGuard, roleGuard],
    data: { roles: ['MEDECIN'] }
  },
  {
    path: 'admin',
    component: AdminDashboardComponent,
    canActivate: [authGuard, roleGuard],
    data: { roles: ['ADMIN'] }
  },
  { path: '**', redirectTo: '/login' }
];