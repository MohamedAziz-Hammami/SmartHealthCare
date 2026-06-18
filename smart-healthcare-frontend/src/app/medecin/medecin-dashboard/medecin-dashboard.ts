import { Component, OnInit, OnDestroy, ViewEncapsulation, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { MedecinHeaderComponent } from '../components/medecin-header/medecin-header';
import { MedecinSidebarComponent } from '../components/medecin-sidebar/medecin-sidebar';
import { ValidationRdvComponent } from '../components/validation-rdv/validation-rdv';
import { TableauDeBordComponent } from '../components/tableau-de-bord/tableau-de-bord';
import { MonProfilComponent } from '../components/mon-profil/mon-profil';
import { PlanningComponent } from '../components/planning/planning';
import { DossiersComponent } from '../components/dossiers/dossiers';
import { PrescriptionsMedecinComponent } from '../components/prescriptions-medecin/prescriptions-medecin';
import { SuggestionsIaComponent } from '../components/suggestions-ia/suggestions-ia.component';
import { MesDemandesComponent } from '../components/mes-demandes/mes-demandes';

@Component({
  selector: 'app-medecin-dashboard',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [
    CommonModule,
    MedecinHeaderComponent,
    MedecinSidebarComponent,
    ValidationRdvComponent,
    TableauDeBordComponent,
    MonProfilComponent,
    PlanningComponent,
    DossiersComponent,
    PrescriptionsMedecinComponent,
    SuggestionsIaComponent,
    MesDemandesComponent
  ],
  templateUrl: './medecin-dashboard.html',
  styleUrl: './medecin-dashboard.css'
})
export class MedecinDashboardComponent implements OnInit, OnDestroy {
  currentSection: string = 'dashboard';
  userName: string = '';
  userSpecialite: string = '';
  medecinId: string = '';

  prescriptionPatientFilter: { patientId: string; patientNom: string; prescriptionId?: string | null } | null = null;
  prescriptionAiSuggestion: any = null;
  
  dossierPatientFilter: { patientId: string; patientNom: string } | null = null;
  dossierAiData: any = null; // Contains aiSuggestion and autoOpen info
  iaPreSelectedPatient: any = null;
  mesDemandesFilter: string = '';
  mesDemandesDayFilter: string = '';

  // Notifications
  notifications: any[] = [];
  unreadCount: number = 0;

  // RDV badge
  pendingRdvCount: number = 0;
  pendingRequestCount: number = 0;
  loadingSync: boolean = false;
  toast: any = null;

  private pollInterval: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (!userStr) { this.router.navigate(['/login']); return; }
    const user = JSON.parse(userStr);
    if (user.role !== 'MEDECIN') { this.router.navigate(['/login']); return; }
    this.userName = (user.nom || '').replace(/^Dr\.\s*/i, '').trim();
    this.userSpecialite = user.specialite || 'Médecin';
    this.medecinId = user.userId || user.id || user._id || '';

    this.loadNotifications();
    this.loadPendingCount();
    this.pollInterval = setInterval(() => {
      this.loadNotifications();
      this.loadPendingCount();
    }, 30000);
  }

  ngOnDestroy() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  loadNotifications() {
    if (!this.medecinId) return;
    // ✅ Correct endpoint matching the backend controller
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          this.notifications = (data || []).sort((a, b) =>
            new Date(b.dateEnvoi || b.createdAt || 0).getTime() -
            new Date(a.dateEnvoi || a.createdAt || 0).getTime()
          );
          this.unreadCount = this.notifications.filter(n => !n.lu).length;
          this.cdr.detectChanges();
        },
        error: () => { this.notifications = []; this.unreadCount = 0; }
      });
  }

  loadPendingCount() {
    if (!this.medecinId) return;
    this.http.get<any[]>(`http://localhost:8080/api/rendezvous/medecin/${this.medecinId}`)
      .subscribe({
        next: (data) => {
          this.pendingRdvCount = (data || []).filter(r => r.statut === 'EN_ATTENTE').length;
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  markAllAsRead() {
    // Optimistic local update
    this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
    this.unreadCount = 0;
    this.cdr.detectChanges();
    // ✅ Correct endpoint
    this.http.put(`http://localhost:8080/api/notifications/user/${this.medecinId}/lire-tout`, {})
      .subscribe({ error: () => {} });
  }

  syncNotificationsReadAll() {
    this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
    this.unreadCount = 0;
    this.cdr.detectChanges();
  }

  getNotifIcon(type: string): string {
    const map: Record<string, string> = {
      'BIENVENUE': '🎉', 'RDV_EN_ATTENTE': '📅', 'RDV_DEMANDE': '📅',
      'RDV_CONFIRME': '✅', 'RDV_ANNULE': '❌',
      'PRESCRIPTION': '💊', 'MESSAGE': '💬', 'SYSTEM': '🔔'
    };
    return map[type] || '🔔';
  }

  formatNotifTime(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'À l\'instant';
    if (diff < 3600) return `Il y a ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `Il y a ${Math.floor(diff / 3600)}h`;
    const days = Math.floor(diff / 86400);
    return `Il y a ${days} jour${days > 1 ? 's' : ''}`;
  }

  syncIdentity() {
    if (this.loadingSync) return;
    this.loadingSync = true;
    window.alert('🚀 Synchronisation demandée ! Le système va maintenant mettre à jour toutes les identités patients...');
    this.showToast('info', '🔄 Synchronisation en cours...');
    
    this.http.get(`http://localhost:8080/api/patients/fix-all-identities`, { responseType: 'text' }).subscribe({
      next: (res) => {
        this.loadingSync = false;
        this.showToast('success', '✅ Synchronisation réussie !');
        this.loadNotifications();
        this.loadPendingCount();
        this.cdr.detectChanges();
        // Force refresh of the current view
        const oldSection = this.currentSection;
        this.currentSection = '';
        this.cdr.detectChanges();
        setTimeout(() => {
          this.currentSection = oldSection;
          this.cdr.detectChanges();
        }, 100);
      },
      error: () => {
        this.loadingSync = false;
        this.showToast('error', '❌ Échec de la synchronisation');
      }
    });
  }

  showToast(type: string, message: string) {
    this.toast = { type, message };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 4000);
  }

  onSectionChange(section: string) {
    console.log('[DASHBOARD] onSectionChange received:', section);
    if (section === 'sync') {
      this.syncIdentity();
      return;
    }
    if (section === 'logout') {
      localStorage.removeItem('user');
      this.router.navigate(['/login']);
      return;
    }
    this.prescriptionPatientFilter = null;
    this.currentSection = section;

    // Mark all as read when opening notifications page
    if (section === 'notifications' && this.unreadCount > 0) {
      this.markAllAsRead();
    }
  }

  onNavigateTo(event: { section: string; data?: any }) {
    if (event.section === 'prescriptions' && event.data) {
      this.prescriptionPatientFilter = {
        patientId:      event.data.patientId,
        patientNom:     event.data.patientNom,
        prescriptionId: event.data.prescriptionId
      };
      this.prescriptionAiSuggestion = event.data.aiSuggestion || null;
      this.dossierPatientFilter = null;
    } else if (event.section === 'patients' && event.data) {
      this.dossierPatientFilter = {
        patientId: event.data.patientId,
        patientNom: event.data.patientNom
      };
      this.dossierAiData = {
        aiSuggestion: event.data.aiSuggestion,
        autoOpenPrescription: event.data.autoOpenPrescription,
        rdvId: event.data.rdvId,
        rdvDate: event.data.rdvDate
      };
      this.prescriptionPatientFilter = null;
      this.prescriptionAiSuggestion = null;
    } else if (event.section === 'ia') {
      this.prescriptionPatientFilter = null;
      this.prescriptionAiSuggestion = null;
      this.dossierPatientFilter = null;
      this.dossierAiData = null;
      // Pass patient context to Suggestions IA
      this.iaPreSelectedPatient = event.data;
    } else if (event.section === 'mes-demandes' && event.data) {
      this.mesDemandesFilter = event.data.type || '';
      this.mesDemandesDayFilter = event.data.dayKey || '';
    } else {
      this.prescriptionPatientFilter = null;
      this.prescriptionAiSuggestion = null;
      this.dossierPatientFilter = null;
      this.dossierAiData = null;
      this.mesDemandesFilter = '';
      this.mesDemandesDayFilter = '';
    }
    this.currentSection = event.section;
    this.cdr.detectChanges();
  }

  clearDossierAiData() {
    this.dossierAiData = null;
    this.cdr.detectChanges();
  }
}