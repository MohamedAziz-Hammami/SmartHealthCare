import { Component, OnInit, ViewEncapsulation, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { AdminHeaderComponent } from '../components/admin-header/admin-header';
import { AdminSidebarComponent } from '../components/admin-sidebar/admin-sidebar';
import { AdminAccueilComponent } from '../components/admin-accueil/admin-accueil';
import { DemandesMedecinsComponent } from '../components/demandes-medecins/demandes-medecins';
import { GestionUtilisateursComponent } from '../components/gestion-utilisateurs/gestion-utilisateurs';
import { SupervisionRdvComponent } from '../components/supervision-rdv/supervision-rdv';
import { RapportsStatistiquesComponent } from '../components/rapports-statistiques/rapports-statistiques';
import { SpecialitesComponent } from '../components/specialites/specialites';
import { ConfigurationSystemeComponent } from '../components/configuration-systeme/configuration-systeme';
import { AdminMonProfilComponent } from '../components/admin-mon-profil/admin-mon-profil';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AdminHeaderComponent,
    AdminSidebarComponent,
    AdminAccueilComponent,
    DemandesMedecinsComponent,
    GestionUtilisateursComponent,
    SupervisionRdvComponent,
    RapportsStatistiquesComponent,
    SpecialitesComponent,
    ConfigurationSystemeComponent,
    AdminMonProfilComponent
  ],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
  encapsulation: ViewEncapsulation.None
})
export class AdminDashboardComponent implements OnInit {
  currentSection: string = 'dashboard';
  adminNom: string = 'Admin';

  stats: any = {
    totalUsers: 0, totalPatients: 0, totalMedecins: 0,
    pendingMedecins: 0, totalRdv: 0, rdvToday: 0,
    rdvConfirmes: 0, rdvEnAttente: 0
  };
  rdvBySpecialite: any[] = [];
  topMedecins: any[] = [];
  recentActivity: any[] = [];
  pendingDoctors: any[] = [];

  allUsers: any[] = [];
  filteredUsers: any[] = [];
  searchUser: string = '';
  filterRole: string = '';
  filterStatut: string = '';
  filterSpecialite: string = '';

  toast: any = null;
  confirmModal: any = null;
  profileModal: any = null;
  editModal: any = null;
  editData: any = {};
  selectedRdv: any = null;

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (!userStr) { this.router.navigate(['/login']); return; }
    const user = JSON.parse(userStr);
    if (user.role !== 'ADMIN') { this.router.navigate(['/login']); return; }
    this.adminNom = user.nom || 'Admin';
    this.loadDashboardData();
  }

  loadDashboardData() {
    this.loadStats();
    this.loadPendingDoctors();
    this.loadRdvBySpecialite();
    this.loadTopMedecins();
    this.loadRecentActivity();
  }

  loadStats() {
    this.http.get<any>('http://localhost:8080/api/admin/stats')
      .subscribe({ next: (d) => { this.stats = d; this.cdr.detectChanges(); } });
  }

  loadPendingDoctors() {
    this.http.get<any[]>('http://localhost:8080/api/admin/medecins/en-attente')
      .subscribe({ next: (d) => { this.pendingDoctors = d; this.cdr.detectChanges(); } });
  }

  loadRdvBySpecialite() {
    this.http.get<any[]>('http://localhost:8080/api/admin/stats/by-specialite')
      .subscribe({ next: (d) => { this.rdvBySpecialite = d; this.cdr.detectChanges(); } });
  }

  loadTopMedecins() {
    this.http.get<any[]>('http://localhost:8080/api/admin/stats/top-medecins')
      .subscribe({ next: (d) => { this.topMedecins = d; this.cdr.detectChanges(); } });
  }

  loadRecentActivity() {
    this.http.get<any[]>('http://localhost:8080/api/admin/stats/recent-activity')
      .subscribe({ next: (d) => { this.recentActivity = d; this.cdr.detectChanges(); } });
  }

  loadAllUsers() {
    this.http.get<any[]>('http://localhost:8080/api/admin/users')
      .subscribe({
        next: (d) => {
          this.allUsers = d;
          this.filteredUsers = d;
          this.cdr.detectChanges();
        }
      });
  }

  onSectionChange(section: string) {
    if (section === 'logout') {
      localStorage.removeItem('user');
      this.router.navigate(['/login']);
      return;
    }
    this.currentSection = section;
    if (section === 'users') this.loadAllUsers();
    if (section === 'dashboard') this.loadDashboardData();
  }

  applyFilters() {
    this.filteredUsers = this.allUsers.filter(u => {
      const matchSearch = !this.searchUser ||
        u.nom?.toLowerCase().includes(this.searchUser.toLowerCase()) ||
        u.email?.toLowerCase().includes(this.searchUser.toLowerCase());
      const matchRole = !this.filterRole || u.role === this.filterRole;
      const matchStatut = !this.filterStatut || u.statut === this.filterStatut;
      const matchSpec = !this.filterSpecialite ||
        (u.specialite && u.specialite.toLowerCase() === this.filterSpecialite.toLowerCase());
      return matchSearch && matchRole && matchStatut && matchSpec;
    });
    this.cdr.detectChanges();
  }

  toggleStatut(user: any) {
    const newStatut = user.statut === 'ACTIF' ? 'désactiver' : 'activer';
    this.confirmAction(
      `${user.statut === 'ACTIF' ? '🔴 Désactiver' : '🟢 Activer'} utilisateur`,
      `Voulez-vous ${newStatut} le compte de ${user.nom} ?`,
      () => {
        this.http.put<any>(`http://localhost:8080/api/admin/users/${user.id}/toggle-statut`, {})
          .subscribe({
            next: (updated) => {
              const idx = this.allUsers.findIndex(u => u.id === user.id);
              if (idx > -1) this.allUsers[idx] = updated;
              this.applyFilters();
              this.showToast('success', `✅ Compte ${updated.statut === 'ACTIF' ? 'activé' : 'désactivé'} !`);
            }
          });
      }
    );
  }

  viewProfile(user: any) {
    this.profileModal = { ...user, _statsLoaded: false };
    this.loadUserStats(user);
  }

  viewProfileById(userId: string) {
    this.http.get<any[]>('http://localhost:8080/api/admin/users').subscribe({
      next: (users) => {
        const user = users.find(u => u.id === userId);
        if (user) {
          this.currentSection = 'users';
          this.allUsers = users;
          this.filteredUsers = users;
          this.profileModal = { ...user, _statsLoaded: false };
          this.loadUserStats(user);
          this.cdr.detectChanges();
        }
      }
    });
  }

  loadUserStats(user: any) {
    if (!user?.id) return;
    this.http.get<any[]>('http://localhost:8080/api/admin/rdv').subscribe({
      next: (allRdv) => {
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
        if (user.role === 'MEDECIN') {
          const myRdv = allRdv.filter(r => r.medecinId === user.id);
          const myRdvThisMonth = myRdv.filter(r => r.date && String(r.date).startsWith(ym)).length;
          const patientIds = [...new Set(myRdv.map(r => r.patientId).filter(Boolean))];
          const confirmed = myRdv.filter(r => r.statut === 'CONFIRME').length;
          const pending   = myRdv.filter(r => r.statut === 'EN_ATTENTE').length;
          const cancelled = myRdv.filter(r => r.statut === 'ANNULE').length;
          if (this.profileModal?.id === user.id) {
            this.profileModal._stats = { totalRdv: myRdv.length, rdvThisMonth: myRdvThisMonth, totalPatients: patientIds.length, confirmed, pending, cancelled };
            this.profileModal._statsLoaded = true;
            this.cdr.detectChanges();
          }
        } else if (user.role === 'PATIENT') {
          const myRdv = allRdv.filter(r => r.patientId === user.id);
          const myRdvThisMonth = myRdv.filter(r => r.date && String(r.date).startsWith(ym)).length;
          const medecinIds = [...new Set(myRdv.map(r => r.medecinId).filter(Boolean))];
          const confirmed = myRdv.filter(r => r.statut === 'CONFIRME').length;
          const pending   = myRdv.filter(r => r.statut === 'EN_ATTENTE').length;
          const cancelled = myRdv.filter(r => r.statut === 'ANNULE').length;
          const upcoming  = myRdv.filter(r => r.statut !== 'ANNULE' && r.date && new Date(r.date) >= now).length;
          if (this.profileModal?.id === user.id) {
            this.profileModal._stats = { totalRdv: myRdv.length, rdvThisMonth: myRdvThisMonth, totalMedecins: medecinIds.length, confirmed, pending, cancelled, upcoming };
            this.profileModal._statsLoaded = true;
            this.cdr.detectChanges();
          }
        }
      }
    });
  }

  openEdit(user: any) {
    this.editData = {
      id: user.id,
      nom: user.nom,
      email: user.email,
      telephone: user.telephone || '',
      specialite: user.specialite || '',
      adresseCabinet: user.adresseCabinet || '',
      role: user.role
    };
    this.editModal = true;
  }

  saveEdit() {
    this.http.put<any>(`http://localhost:8080/api/admin/users/${this.editData.id}/edit`, this.editData)
      .subscribe({
        next: (updated) => {
          const idx = this.allUsers.findIndex(u => u.id === this.editData.id);
          if (idx > -1) this.allUsers[idx] = updated;
          this.applyFilters();
          this.editModal = false;
          this.showToast('success', '✅ Utilisateur mis à jour !');
        },
        error: () => this.showToast('error', '❌ Erreur lors de la modification')
      });
  }

  deleteUser(user: any) {
    this.confirmAction(
      '🗑️ Supprimer utilisateur',
      `Supprimer définitivement le compte de ${user.nom} ? Cette action est irréversible.`,
      () => {
        this.http.delete(`http://localhost:8080/api/admin/users/${user.id}`)
          .subscribe({
            next: () => {
              this.allUsers = this.allUsers.filter(u => u.id !== user.id);
              this.applyFilters();
              this.showToast('success', '🗑️ Utilisateur supprimé.');
            }
          });
      }
    );
  }

  validerMedecin(doctor: any) {
    this.confirmAction(
      '✅ Valider ce médecin',
      `Confirmer la validation du compte de Dr. ${doctor.nom} ?`,
      () => {
        this.http.put(`http://localhost:8080/api/admin/medecins/${doctor.id}/valider`, {})
          .subscribe({
            next: () => {
              this.pendingDoctors = this.pendingDoctors.filter(d => d.id !== doctor.id);
              this.loadStats();
              this.showToast('success', `✅ Dr. ${doctor.nom} validé avec succès !`);
            }
          });
      }
    );
  }

  rejeterMedecin(doctor: any) {
    this.confirmAction(
      '❌ Refuser ce médecin',
      `Confirmer le refus de la demande de Dr. ${doctor.nom} ?`,
      () => {
        this.http.put(`http://localhost:8080/api/admin/medecins/${doctor.id}/rejeter`, {})
          .subscribe({
            next: () => {
              this.pendingDoctors = this.pendingDoctors.filter(d => d.id !== doctor.id);
              this.loadStats();
              this.showToast('success', `🗑️ Demande de Dr. ${doctor.nom} refusée.`);
            }
          });
      }
    );
  }

  openDocument(url: string) {
    if (!url) {
      this.showToast('error', '❌ Aucun document disponible');
      return;
    }

    try {
      const parsedUrl = new URL(url);
      const host = parsedUrl.hostname.toLowerCase();

      if (host.includes('example.com')) {
        this.showToast('error', '❌ Ce lien est un exemple (example.com), pas un document reel.');
        return;
      }

      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        this.showToast('error', '❌ Lien du document invalide.');
        return;
      }

      window.open(parsedUrl.toString(), '_blank', 'noopener,noreferrer');
    } catch {
      this.showToast('error', '❌ Lien du document invalide.');
    }
  }

  confirmAction(title: string, message: string, onConfirm: () => void) {
    this.confirmModal = { title, message, onConfirm };
  }

  executeConfirm() {
    if (this.confirmModal?.onConfirm) this.confirmModal.onConfirm();
    this.confirmModal = null;
  }

  showToast(type: string, message: string) {
    this.toast = { type, message };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 4000);
  }

  getInitials(nom: string): string {
    return (nom || 'U').split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  getRoleBadgeClass(role: string): string {
    switch (role) {
      case 'PATIENT': return 'badge-patient';
      case 'MEDECIN': return 'badge-medecin';
      case 'ADMIN': return 'badge-admin';
      default: return '';
    }
  }

  getStatutBadgeClass(statut: string): string {
    switch (statut) {
      case 'ACTIF': return 'badge-actif';
      case 'EN_ATTENTE': return 'badge-attente';
      case 'INACTIF': return 'badge-inactif';
      default: return '';
    }
  }

  getRoleIcon(role: string): string {
    switch (role) {
      case 'PATIENT': return '👤';
      case 'MEDECIN': return '⚕️';
      case 'ADMIN': return '👑';
      default: return '👤';
    }
  }

  getStatutIcon(statut: string): string {
    switch (statut) {
      case 'ACTIF': return '🟢';
      case 'EN_ATTENTE': return '🟡';
      case 'INACTIF': return '🔴';
      default: return '⚪';
    }
  }

  getHeroSpecClass(specialite: string): string {
    if (!specialite) return 'pm2-hero-medecin';
    const sn = specialite.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (sn.includes('cardio'))  return 'pm2-hs-cardio';
    if (sn.includes('dent'))    return 'pm2-hs-dentiste';
    if (sn.includes('derm'))    return 'pm2-hs-dermato';
    if (sn.includes('ped'))     return 'pm2-hs-pediatre';
    if (sn.includes('general') || sn.includes('interne')) return 'pm2-hs-generaliste';
    if (sn.includes('gynec'))   return 'pm2-hs-gyneco';
    if (sn.includes('neuro'))   return 'pm2-hs-neuro';
    if (sn.includes('ophtalm')) return 'pm2-hs-ophtalmo';
    if (sn.includes('orthop'))  return 'pm2-hs-ortho';
    if (sn.includes('psychi') || sn.includes('psy')) return 'pm2-hs-psy';
    if (sn.includes('orl'))     return 'pm2-hs-orl';
    if (sn.includes('urol'))    return 'pm2-hs-uro';
    if (sn.includes('endocrin')) return 'pm2-hs-endocrino';
    if (sn.includes('rhumato')) return 'pm2-hs-rhumato';
    if (sn.includes('gastro'))  return 'pm2-hs-gastro';
    if (sn.includes('pneumo'))  return 'pm2-hs-pneumo';
    if (sn.includes('oncol'))   return 'pm2-hs-onco';
    if (sn.includes('radio'))   return 'pm2-hs-radio';
    if (sn.includes('chirurg')) return 'pm2-hs-chirurg';
    if (sn.includes('nephro'))  return 'pm2-hs-nephro';
    if (sn.includes('hemato'))  return 'pm2-hs-hemato';
    return 'pm2-hero-medecin';
  }

  getProfileSpecIcon(specialite: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._rdvRawSvg(specialite));
  }

  getExpTier(years: number): { cssClass: string; label: string } {
    if (years >= 25) return { cssClass: 'exp-legend', label: '🏛️ Légende' };
    if (years >= 15) return { cssClass: 'exp-expert', label: '🎖️ Expert' };
    if (years >= 10) return { cssClass: 'exp-senior', label: '⭐ Senior' };
    if (years >= 5) return { cssClass: 'exp-confirme', label: '✅ Confirmé' };
    if (years >= 2) return { cssClass: 'exp-junior', label: '📘 Junior' };
    return { cssClass: 'exp-debutant', label: '🌱 Débutant' };
  }

  /* ─── RDV Modal helpers ──────────────────────────── */
  formatRdvDate(d: string): string {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('fr-FR', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  getRdvStatutClass(statut: string): string {
    const s = (statut || '').toUpperCase();
    if (s === 'CONFIRME') return 'statut-confirme';
    if (s === 'EN_ATTENTE') return 'statut-attente';
    if (s === 'ANNULE') return 'statut-annule';
    return '';
  }

  getRdvSpecClass(specialite: string): string {
    if (!specialite) return 'spec-default';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return 'spec-cardio';
    if (s.includes('dent')) return 'spec-dentiste';
    if (s.includes('derm')) return 'spec-dermato';
    if (s.includes('péd') || s.includes('ped')) return 'spec-pediatre';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'spec-generaliste';
    if (s.includes('gynéc') || s.includes('gynec')) return 'spec-gyneco';
    if (s.includes('neuro')) return 'spec-neuro';
    if (s.includes('ophtalm')) return 'spec-ophtalmo';
    if (s.includes('orthop')) return 'spec-ortho';
    if (s.includes('psychi')) return 'spec-psy';
    if (s.includes('orl')) return 'spec-orl';
    if (s.includes('urol')) return 'spec-uro';
    if (s.includes('endocrin')) return 'spec-endocrino';
    if (s.includes('rhumato')) return 'spec-rhumato';
    if (s.includes('gastro')) return 'spec-gastro';
    if (s.includes('pneumo')) return 'spec-pneumo';
    if (s.includes('oncol')) return 'spec-onco';
    if (s.includes('radio')) return 'spec-radio';
    if (s.includes('anest')) return 'spec-anest';
    if (s.includes('chirur')) return 'spec-chirurg';
    if (s.includes('néphro') || s.includes('nephro')) return 'spec-nephro';
    if (s.includes('hémato') || s.includes('hemato')) return 'spec-hemato';
    return 'spec-default';
  }

  getRdvSpecIcon(specialite: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._rdvRawSvg(specialite));
  }

  private _rdvRawSvg(specialite: string): string {
    if (!specialite) return this._rdvSvgDefault();
    const s = specialite.toLowerCase();
    if (s.includes('cardio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    if (s.includes('dent'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>`;
    if (s.includes('derm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;
    if (s.includes('péd') || s.includes('ped'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/></svg>`;
    if (s.includes('gynéc') || s.includes('gynec'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>`;
    if (s.includes('neuro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;
    if (s.includes('ophtalm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    if (s.includes('orthop'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">🦴</span>`;
    if (s.includes('psychi'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">💭</span>`;
    if (s.includes('orl'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73" fill="none"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79" fill="none"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/></svg>`;
    if (s.includes('urol'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/></svg>`;
    if (s.includes('oncol'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>`;
    if (s.includes('radio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h6M3 15h6M13 7h5M13 12h5M13 17h5"/></svg>`;
    if (s.includes('anest'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2h4v6l3 3-3 3v6h-4v-6l-3-3 3-3V2z"/></svg>`;
    if (s.includes('chirur'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/></svg>`;
    if (s.includes('néphro') || s.includes('nephro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 5 6 9c0 5 4 9 6 13 2-4 6-8 6-13 0-4-3-7-6-7z"/></svg>`;
    if (s.includes('hémato') || s.includes('hemato'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>`;
    if (s.includes('endocrin'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42" fill="none"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72" fill="none"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72" fill="none"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;
    if (s.includes('rhumato'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3"/><path d="M70 11 L80 11" stroke-width="3"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3"/><path d="M72 27 L82 27" stroke-width="3"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3"/><path d="M74 43 L84 43" stroke-width="3"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5"/><path d="M75 59.5 L87 59.5" stroke-width="3.5"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M27 76 L17 76" stroke-width="3"/><path d="M73 76 L83 76" stroke-width="3"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/></svg>`;
    if (s.includes('gastro'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/><path d="M23 50 C31 47 39 49 42 56" stroke-width="2.2" opacity="0.8"/><path d="M23 64 C31 61 39 63 42 70" stroke-width="2.2" opacity="0.8"/></svg>`;
    if (s.includes('pneumo'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 8 L50 30"/><path d="M50 30 C50 30 42 32 36 38"/><path d="M50 30 C50 30 58 32 64 38"/><path d="M36 38 C28 42 20 50 18 60 C16 70 20 80 26 86 C30 90 35 91 39 89 C43 87 46 82 46 76 L46 42 C42 40 39 38 36 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M21 66 C30 62 40 66 44 78" stroke-width="2.2" opacity="0.7"/><path d="M64 38 C72 42 80 50 82 60 C84 70 80 80 74 86 C70 90 65 91 61 89 C57 87 54 82 54 76 L54 42 C58 40 61 38 64 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M79 66 C70 62 60 66 56 78" stroke-width="2.2" opacity="0.7"/></svg>`;
    return this._rdvSvgDefault();
  }

  private _rdvSvgDefault(): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
  }
}
