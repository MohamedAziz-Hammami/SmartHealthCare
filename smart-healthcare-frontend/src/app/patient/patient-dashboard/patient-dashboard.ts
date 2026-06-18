import { Component, OnInit, OnDestroy, ChangeDetectorRef, ViewEncapsulation, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';

import { HeaderComponent } from '../components/header/header';
import { SidebarComponent } from '../components/sidebar/sidebar';
import { ProfileComponent } from '../components/profile/profile';
import { RdvComponent } from '../components/rdv/rdv';
import { OrdonnancesComponent } from '../components/ordonnances/ordonnances';
import { HistoriqueComponent } from '../components/historique/historique';
import { AccueilComponent } from '../components/accueil/accueil';
import { DiagnosticIaComponent } from '../components/diagnostic-ia/diagnostic-ia.component';
import { DoctorModalComponent } from '../components/doctor-modal/doctor-modal.component';

@Component({
  selector: 'app-patient-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    HeaderComponent,
    SidebarComponent,
    ProfileComponent,
    RdvComponent,
    OrdonnancesComponent,
    HistoriqueComponent,
    AccueilComponent,
    DiagnosticIaComponent,
    DoctorModalComponent
  ],
  templateUrl: './patient-dashboard.html',
  styleUrls: ['./patient-dashboard.css'],
  encapsulation: ViewEncapsulation.None
})
export class PatientDashboardComponent implements OnInit, OnDestroy {
  @ViewChild('accueilRef') accueilRef!: AccueilComponent;

  currentSection: string = 'accueil';
  userName: string = 'Patient';
  userRole: string = 'Patient';
  userId: string = '';
  preselectedMedecin: any = null;
  preselectedDate: string | null = null;
  preselectedSlot: string | null = null;
  pendingAiData: { aiDiagnosis: string; aiConfidence: number; symptomsReported: string[] } | null = null;

  isDoctorModalVisible: boolean = false;
  selectedDoctorForModal: any = null;
  selectedRect: DOMRect | null = null;

  notifications: any[] = [];
  private pollInterval: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const userStr = localStorage.getItem('user');
    if (!userStr) { this.router.navigate(['/login']); return; }
    const user = JSON.parse(userStr);
    if (user.role !== 'PATIENT') { this.router.navigate(['/login']); return; }
    this.userName = user.nom || 'Patient';
    this.userRole = user.role || 'Patient';
    this.userId = user.userId || user.id || user._id || '';
    this.loadNotifications();
    this.pollInterval = setInterval(() => this.loadNotifications(), 30000);
  }

  ngOnDestroy() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  get unreadCount(): number {
    return this.notifications.filter(n => !n.lu).length;
  }

  loadNotifications() {
    if (!this.userId) return;
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.userId}`)
      .subscribe({
        next: (data) => {
          this.notifications = (data || []).sort((a, b) =>
            new Date(b.dateEnvoi || b.createdAt || 0).getTime() -
            new Date(a.dateEnvoi || a.createdAt || 0).getTime()
          );
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  markAllAsRead() {
    this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
    this.cdr.detectChanges();
    this.http.put(`http://localhost:8080/api/notifications/user/${this.userId}/lire-tout`, {})
      .subscribe({ error: () => {} });
  }

  syncNotificationsReadAll() {
    this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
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
    if (diff < 60) return "À l'instant";
    if (diff < 3600) return `Il y a ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `Il y a ${Math.floor(diff / 3600)}h`;
    const days = Math.floor(diff / 86400);
    return `Il y a ${days} jour${days > 1 ? 's' : ''}`;
  }

  onSectionChange(section: string) {
    if (section === 'logout') {
      localStorage.removeItem('user');
      this.router.navigate(['/login']);
      return;
    }

    if (section !== 'rdv') {
      this.preselectedMedecin = null;
      this.pendingAiData = null;
      this.focusedRdvId = null;
    }

    this.currentSection = section;
    if (section === 'notifications' && this.unreadCount > 0) {
      this.markAllAsRead();
    }
  }

  pulseTimerFlag: boolean = false;
  rdvPulseTimerFlag: boolean = false;
  focusedRdvId: string | null = null;
  
  onNavigateToHistoriqueFromPopup() {
    this.pulseTimerFlag = true;
    this.onSectionChange('historique');
    // Reset flag after animation completes
    setTimeout(() => {
      this.pulseTimerFlag = false;
    }, 4000);
  }

  onNavigateToRdvFromPopup() {
    this.rdvPulseTimerFlag = true;
    this.focusedRdvId = null;
    this.onSectionChange('rdv');
    // Reset flag after animation completes
    setTimeout(() => {
      this.rdvPulseTimerFlag = false;
    }, 4000);
  }

  onNavigateToRdvFromHistorique(rdv: any) {
    this.preselectedMedecin = null;
    this.pendingAiData = null;
    this.focusedRdvId = null;
    this.rdvPulseTimerFlag = true;
    this.currentSection = 'rdv';
    setTimeout(() => {
      this.focusedRdvId = rdv?.id != null ? String(rdv.id) : null;
      this.cdr.detectChanges();
    }, 30);
    setTimeout(() => {
      this.rdvPulseTimerFlag = false;
      this.cdr.detectChanges();
    }, 4000);
  }

  onDoctorSelected(event: { doctor: any, rect: DOMRect }) {
    console.log("Opening doctor modal for:", event.doctor);
    this.selectedDoctorForModal = event.doctor;
    this.selectedRect = event.rect;
    this.isDoctorModalVisible = true;
    this.cdr.detectChanges();
  }

  onModalClosed() {
    this.isDoctorModalVisible = false;
    if (this.accueilRef) {
      this.accueilRef.restoreCard();
    }
    this.cdr.detectChanges();
  }

  onBookFromModal(event: any) {
    this.isDoctorModalVisible = false;
    this.preselectedMedecin = event.medecin || event;
    this.preselectedDate = event.date || null;
    this.preselectedSlot = event.slot || null;
    this.pendingAiData = null;
    this.currentSection = 'rdv';
    
    // Reset inputs after they've been picked up by child component
    setTimeout(() => { 
      this.preselectedMedecin = null; 
      this.preselectedDate = null;
      this.preselectedSlot = null;
      this.cdr.detectChanges(); 
    }, 0);
  }

  onDiagnosticRdv(event: any): void {
    this.preselectedMedecin = event.doctor;
    this.pendingAiData = event.aiResult || null;
    this.currentSection = 'rdv';
  }
}