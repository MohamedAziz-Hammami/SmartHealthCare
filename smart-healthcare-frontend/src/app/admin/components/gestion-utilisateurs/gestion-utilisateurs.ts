import { Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-gestion-utilisateurs',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './gestion-utilisateurs.html',
  styleUrl: './gestion-utilisateurs.css'
})
export class GestionUtilisateursComponent implements OnInit {
  @Input() users: any[] = [];
  @Output() viewProfile = new EventEmitter<any>();
  @Output() openEdit = new EventEmitter<any>();
  @Output() deleteUser = new EventEmitter<any>();
  @Output() toggleStatut = new EventEmitter<any>();

  searchUser: string = '';
  filterRole: string = 'MEDECIN';
  filterStatut: string = '';
  filterSpecialite: string = '';
  specSearch: string = '';
  specDropOpen: boolean = false;
  viewMode: 'table' | 'cards' = 'table';
  specialites: string[] = [];
  
  constructor() {}

  ngOnInit() {
    this.extractSpecialites();
  }

  get filteredSpecialites(): string[] {
    if (!this.specSearch) return this.specialites;
    const term = this.specSearch.toLowerCase();
    return this.specialites.filter(s => s.toLowerCase().includes(term));
  }

  extractSpecialites() {
    const specs = new Set<string>();
    this.users.forEach(u => {
      if (u.role === 'MEDECIN' && u.specialite) {
        specs.add(u.specialite);
      }
    });
    this.specialites = Array.from(specs).sort();
  }

  selectSpec(s: string) {
    this.filterSpecialite = s;
    this.specDropOpen = false;
    this.specSearch = '';
  }

  clearSpec() {
    this.filterSpecialite = '';
    this.specDropOpen = false;
    this.specSearch = '';
  }

  onSearchChange(val: string) {
    this.searchUser = val;
  }

  onRoleChange(val: string) {
    this.filterRole = val;
    this.filterSpecialite = '';
  }

  onStatutChange(val: string) {
    this.filterStatut = val;
  }

  get filteredUsers() {
    return this.users.filter((user) => {
      const matchRole = this.filterRole ? user.role === this.filterRole : true;
      const matchStatut = this.filterStatut ? user.statut === this.filterStatut : true;
      const term = this.searchUser.toLowerCase();
      const matchSearch =
        (user.nom && user.nom.toLowerCase().includes(term)) ||
        (user.email && user.email.toLowerCase().includes(term));
      const matchSpec =
        this.filterRole === 'MEDECIN' && this.filterSpecialite
          ? user.specialite === this.filterSpecialite
          : true;
      return matchRole && matchStatut && matchSearch && matchSpec;
    });
  }

  get usersCount() {
    return this.filteredUsers.length;
  }

  getInitials(nom: string): string {
    if (!nom) return '?';
    const parts = nom.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  getRoleIcon(role: string): string {
    switch (role) {
      case 'ADMIN': return '🛡️';
      case 'MEDECIN': return '⚕️';
      case 'PATIENT': return '👤';
      default: return '❓';
    }
  }

  getStatutIcon(statut: string): string {
    switch (statut) {
      case 'ACTIF': return '🟢';
      case 'INACTIF': return '🔴';
      case 'EN_ATTENTE': return '⏳';
      default: return '⚪';
    }
  }

  getRoleBadgeClass(role: string): string {
    switch (role) {
      case 'ADMIN': return 'badge-admin';
      case 'MEDECIN': return 'badge-medecin';
      case 'PATIENT': return 'badge-patient';
      default: return '';
    }
  }

  getStatutBadgeClass(statut: string): string {
    switch (statut) {
      case 'ACTIF': return 'badge-actif';
      case 'INACTIF': return 'badge-inactif';
      case 'EN_ATTENTE': return 'badge-attente';
      default: return '';
    }
  }

  getAvatarColor(user: any): string {
    if (user.role === 'ADMIN') return 'linear-gradient(135deg, #f59e0b, #a14305)';
    if (user.role === 'PATIENT') return 'linear-gradient(135deg, #6366f1, #3730a3)';
    if (user.role === 'MEDECIN') {
      if (!user.specialite) return 'linear-gradient(135deg, #14b8a6, #064e3b)';
      const s = user.specialite.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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
      return 'linear-gradient(135deg, #14b8a6, #064e3b)';
    }
    return 'linear-gradient(135deg, #475569, #64748b)';
  }
}
