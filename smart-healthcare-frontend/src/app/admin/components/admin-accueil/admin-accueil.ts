import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-admin-accueil',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-accueil.html',
  styleUrl: './admin-accueil.css'
})
export class AdminAccueilComponent implements OnInit, OnDestroy {
  @Input() stats: any;
  @Input() rdvBySpecialite: any[] = [];
  @Input() topMedecins: any[] = [];
  @Input() recentActivity: any[] = [];
  @Input() pendingDoctors: any[] = [];
  @Output() navigateTo = new EventEmitter<string>();

  lastRefresh: Date = new Date();
  private refreshInterval: any;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.computeDerivedStats();
    this.refreshInterval = setInterval(() => {
      this.lastRefresh = new Date();
      this.cdr.detectChanges();
    }, 60000);
  }

  ngOnDestroy() {
    if (this.refreshInterval) clearInterval(this.refreshInterval);
  }

  computeDerivedStats() {
    // Reserved for future derived stats from API
  }

  goTo(section: string) {
    this.navigateTo.emit(section);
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

  getBarWidth(percentage: number): string {
    return Math.max(5, percentage || 0) + '%';
  }

  getSpecialiteColor(index: number): string {
    const colors = ['#14b8a6', '#22c55e', '#3b82f6', '#a855f7', '#ef4444', '#06b6d4'];
    return colors[index % colors.length];
  }
}
