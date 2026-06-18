import { Component, Input, Output, EventEmitter, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-demandes-medecins',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './demandes-medecins.html',
  styleUrl: './demandes-medecins.css'
})
export class DemandesMedecinsComponent implements OnInit {
  @Input() pendingDoctors: any[] = [];
  @Output() valider = new EventEmitter<any>();
  @Output() rejeter = new EventEmitter<any>();
  @Output() openDocument = new EventEmitter<string>();
  @Output() navigateTo = new EventEmitter<string>();
  @Output() viewDoctorProfile = new EventEmitter<string>();

  activeTab: 'inscriptions' | 'requetes' = 'inscriptions';

  doctorRequests: any[] = [];
  filteredRequests: any[] = [];
  filterStatus: string = 'EN_ATTENTE';
  filterType: string = '';
  private medecinsById = new Map<string, any>();

  // Modal for admin response
  rejectModal: any = null;
  rejectComment: string = '';

  // Modal for request details
  detailsModal: any = null;

  toast: { message: string; type: 'success' | 'error' } | null = null;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.loadMedecins();
    this.loadRequests();
  }

  loadMedecins() {
    this.http.get<any[]>('http://localhost:8080/api/medecins').subscribe({
      next: (medecins) => {
        const entries: Array<[string, any]> = (medecins || [])
          .map(m => [String(m.id || m._id), m] as [string, any])
          .filter(([id]) => !!id);
        this.medecinsById = new Map(entries);
        this.enrichRequestsWithMedecins();
        this.applyFilters();
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  loadRequests() {
    this.http.get<any[]>('http://localhost:8080/api/doctor-requests').subscribe({
      next: (data) => {
        this.doctorRequests = data.sort((a, b) =>
          new Date(b.dateCreation).getTime() - new Date(a.dateCreation).getTime()
        );
        this.enrichRequestsWithMedecins();
        this.applyFilters();
        this.cdr.detectChanges();
      },
      error: () => this.showToast('Erreur lors du chargement des requêtes', 'error')
    });
  }

  applyFilters() {
    this.filteredRequests = this.doctorRequests.filter(r => {
      const matchStatus = !this.filterStatus || r.status === this.filterStatus;
      const matchType = !this.filterType || r.type === this.filterType;
      return matchStatus && matchType;
    });
    this.cdr.detectChanges();
  }

  setStatusFilter(status: string) {
    this.filterStatus = status;
    this.applyFilters();
  }

  get approvedCount(): number {
    return this.doctorRequests.filter(r => r.status === 'APPROUVE').length;
  }

  get refusedCount(): number {
    return this.doctorRequests.filter(r => r.status === 'REFUSE').length;
  }

  getDayForDate(dateStr: string): string {
    if (!dateStr) return '--';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '--';
    return String(d.getDate()).padStart(2, '0');
  }

  getMonthForDate(dateStr: string): string {
    if (!dateStr) return '---';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '---';
    const months = ['JAN', 'FEV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOU', 'SEP', 'OCT', 'NOV', 'DEC'];
    return months[d.getMonth()];
  }

  private enrichRequestsWithMedecins() {
    if (!this.doctorRequests.length || this.medecinsById.size === 0) return;
    this.doctorRequests = this.doctorRequests.map(r => {
      const medecinId = r.medecinId || r.medecin?.id || r.medecin?._id;
      const medecin = medecinId ? this.medecinsById.get(String(medecinId)) : null;
      return {
        ...r,
        medecinSpecialite: r.medecinSpecialite || medecin?.specialite || r.specialite
      };
    });
  }

  get pendingCount(): number {
    return this.doctorRequests.filter(r => r.status === 'EN_ATTENTE').length;
  }

  approveRequest(req: any) {
    this.http.put<any>(`http://localhost:8080/api/doctor-requests/${req.id}/status`, {
      status: 'APPROUVE',
      commentaire: ''
    }).subscribe({
      next: (updated) => {
        this.updateLocal(updated);
        this.showToast(`✅ Demande de Dr. ${req.medecinNom} approuvée !`, 'success');
      },
      error: () => this.showToast('❌ Erreur lors de l\'approbation', 'error')
    });
  }

  openRejectModal(req: any) {
    this.rejectModal = req;
    this.rejectComment = '';
    this.cdr.detectChanges();
  }

  openDetailsModal(req: any) {
    this.detailsModal = req;
    this.cdr.detectChanges();
  }

  onViewDoctorProfile(medecinId: string) {
    this.detailsModal = null;
    this.viewDoctorProfile.emit(medecinId);
  }

  confirmReject() {
    if (!this.rejectModal) return;
    this.http.put<any>(`http://localhost:8080/api/doctor-requests/${this.rejectModal.id}/status`, {
      status: 'REFUSE',
      commentaire: this.rejectComment
    }).subscribe({
      next: (updated) => {
        this.updateLocal(updated);
        this.showToast(`❌ Demande refusée.`, 'error');
        this.rejectModal = null;
        this.cdr.detectChanges();
      },
      error: () => this.showToast('❌ Erreur lors du refus', 'error')
    });
  }

  private updateLocal(updated: any) {
    const idx = this.doctorRequests.findIndex(r => r.id === updated.id);
    if (idx > -1) this.doctorRequests[idx] = updated;
    this.applyFilters();
    this.cdr.detectChanges();
  }

  formatType(type: string): string {
    switch (type) {
      case 'CONGE': return '🧳 Demande de Congé';
      case 'DEROGATION_HORAIRE': return '🔓 Exception de Jour';
      case 'CHANGEMENT_HORAIRE': return '⏳ Changement d\'Horaire';
      case 'DUREE_CRENEAU': return '⏱️ Durée de Créneau';
      default: return type;
    }
  }

  formatDetails(req: any): string {
    const d = req.details;
    if (!d) return '—';
    if (req.type === 'CONGE') return `Du ${d.dateDebut} au ${d.dateFin}${d.motif ? ' — ' + d.motif : ''}`;
    
    if (req.type === 'DEROGATION_HORAIRE') {
      const dayName = d.jour ? d.jour.charAt(0).toUpperCase() + d.jour.slice(1) : d.date || 'jour';
      const period = d.dateDebutApp && d.dateFinApp ? ` (Du ${d.dateDebutApp} au ${d.dateFinApp})` : '';
      return `Déblocage du ${dayName} de ${d.heureDebut || '—'} à ${d.heureFin || '—'}${period}${d.motif ? ' — ' + d.motif : ''}`;
    }
    
    if (req.type === 'CHANGEMENT_HORAIRE') {
      const dayName = d.jour ? d.jour.charAt(0).toUpperCase() + d.jour.slice(1) : d.date || 'jour';
      const period = d.dateDebutApp && d.dateFinApp ? ` (Du ${d.dateDebutApp} au ${d.dateFinApp})` : '';
      return `Modification des horaires du ${dayName} de ${d.heureDebut || '—'} à ${d.heureFin || '—'}${period}${d.motif ? ' — ' + d.motif : ''}`;
    }
    
    if (req.type === 'DUREE_CRENEAU') return `Nouvelle durée : ${d.nouvelleDuree} min`;
    return JSON.stringify(d);
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'EN_ATTENTE': return 'status-pending';
      case 'APPROUVE': return 'status-approved';
      case 'REFUSE': return 'status-refused';
      default: return '';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'EN_ATTENTE': return '⏳ En attente';
      case 'APPROUVE': return '✅ Approuvé';
      case 'REFUSE': return '❌ Refusé';
      default: return status;
    }
  }

  getTypeIcon(type: string): string {
    switch (type) {
      case 'CONGE': return '🧳';
      case 'DEROGATION_HORAIRE': return '🔓';
      case 'CHANGEMENT_HORAIRE': return '⏳';
      case 'DUREE_CRENEAU': return '⏱️';
      default: return '📋';
    }
  }

  getRequestAvatarColor(req: any): string {
    const specialite =
      req?.medecinSpecialite ||
      req?.specialite ||
      req?.medecin?.specialite ||
      req?.medecin?.specialiteNom ||
      req?.details?.specialite ||
      '';
    const s = specialite.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (s.includes('cardio')) return 'linear-gradient(135deg, rgba(239,68,68,0.8), rgba(120,0,0,1))';
    if (s.includes('dent')) return 'linear-gradient(135deg, rgba(59,130,246,0.8), rgba(30,58,138,1))';
    if (s.includes('derm')) return 'linear-gradient(135deg, rgba(255,140,66,0.8), rgba(201,75,10,1))';
    if (s.includes('ped')) return 'linear-gradient(135deg, rgba(234,179,8,0.8), rgba(92,70,0,1))';
    if (s.includes('general') || s.includes('interne')) return 'linear-gradient(135deg, rgba(20,184,166,0.8), rgba(6,78,59,1))';
    if (s.includes('gynec')) return 'linear-gradient(135deg, rgba(244,114,182,0.8), rgba(131,24,67,1))';
    if (s.includes('neuro')) return 'linear-gradient(135deg, rgba(168,85,247,0.8), rgba(76,29,149,1))';
    if (s.includes('ophtalm')) return 'linear-gradient(135deg, rgba(6,182,212,0.8), rgba(14,116,144,1))';
    if (s.includes('orthop')) return 'linear-gradient(135deg, rgba(234,179,8,0.8), rgba(92,70,0,1))';
    if (s.includes('psy')) return 'linear-gradient(135deg, rgba(139,92,246,0.8), rgba(76,29,149,1))';
    if (s.includes('orl')) return 'linear-gradient(135deg, rgba(244,63,94,0.8), rgba(120,20,40,1))';
    if (s.includes('uro')) return 'linear-gradient(135deg, rgba(34,197,94,0.8), rgba(6,78,40,1))';
    if (s.includes('endocrin')) return 'linear-gradient(135deg, rgba(253,230,138,0.8), rgba(92,70,0,1))';
    if (s.includes('rhumato')) return 'linear-gradient(135deg, rgba(249,115,22,0.8), rgba(100,40,0,1))';
    if (s.includes('gastro')) return 'linear-gradient(135deg, rgba(252,165,165,0.8), rgba(120,10,10,1))';
    if (s.includes('pneumo')) return 'linear-gradient(135deg, rgba(147,197,253,0.8), rgba(30,58,138,1))';
    if (s.includes('onco')) return 'linear-gradient(135deg, rgba(196,181,253,0.8), rgba(76,29,149,1))';
    if (s.includes('radio')) return 'linear-gradient(135deg, rgba(103,232,249,0.8), rgba(14,116,144,1))';
    if (s.includes('chirurg')) return 'linear-gradient(135deg, rgba(249,168,212,0.8), rgba(131,24,67,1))';
    if (s.includes('nephro')) return 'linear-gradient(135deg, rgba(252,165,165,0.8), rgba(120,10,10,1))';
    if (s.includes('hemato')) return 'linear-gradient(135deg, rgba(239,68,68,0.8), rgba(120,0,0,1))';
    if (s) return 'linear-gradient(135deg, #14b8a6, #064e3b)';

    const nameSeed = (req?.medecinNom || '').toLowerCase();
    const palette = [
      'linear-gradient(135deg, #1d4ed8, #3b82f6)',
      'linear-gradient(135deg, #15803d, #22c55e)',
      'linear-gradient(135deg, #065f46, #14b8a6)',
      'linear-gradient(135deg, #8b5cf6, #6d28d9)',
      'linear-gradient(135deg, #f59e0b, #a14305)',
      'linear-gradient(135deg, #ef4444, #991b1b)'
    ];
    const hash = nameSeed.split('').reduce((acc: number, ch: string) => acc + ch.charCodeAt(0), 0);
    return palette[hash % palette.length];
  }

  formatDayLabel(details: any): string {
    const raw = details?.jour || details?.date;
    if (!raw) return 'Jour';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  formatExactDate(details: any): string {
    const raw = details?.date || details?.dateDebutApp || '';
    if (!raw) return '—';
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  formatTimeRange(details: any): string {
    const start = details?.heureDebut || '—';
    const end = details?.heureFin || '—';
    return `${start} - ${end}`;
  }

  formatDate(d: string): string {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  formatDateLong(d: string): string {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }

  computeDuration(dateDebut: string, dateFin: string): string {
    if (!dateDebut || !dateFin) return '';
    const d1 = new Date(dateDebut);
    const d2 = new Date(dateFin);
    const totalDays = Math.round((d2.getTime() - d1.getTime()) / (1000*60*60*24)) + 1;
    if (totalDays < 1) return '';
    if (totalDays >= 30) {
      const months = Math.floor(totalDays / 30);
      const days = totalDays % 30;
      return days > 0 ? `${months} mois ${days} jour${days > 1 ? 's' : ''}` : `${months} mois`;
    }
    return `${totalDays} jour${totalDays > 1 ? 's' : ''}`;
  }

  getInitials(nom: string): string {
    return (nom || 'D').split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }

  showToast(message: string, type: 'success' | 'error') {
    this.toast = { message, type };
    this.cdr.detectChanges();
    setTimeout(() => { this.toast = null; this.cdr.detectChanges(); }, 4000);
  }
}
