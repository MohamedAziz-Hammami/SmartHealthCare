import { Component, Input, Output, EventEmitter, OnInit, OnChanges, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './header.html',
  styleUrl: './header.css'
})
export class HeaderComponent implements OnInit, OnChanges, OnDestroy {
  @Input() userName: string = '';
  @Input() userRole: string = 'Patient';
  @Input() unreadCount: number = 0;
  @Output() navigateTo = new EventEmitter<string>();
  @Output() allRead = new EventEmitter<void>();

  showDropdown: boolean = false;
  notifications: any[] = [];
  userId: string = '';
  private intervalId: any;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      // Safety check: only load if actually a PATIENT
      if (user.role !== 'PATIENT') return;
      this.userId = user.userId || user.id || user._id || '';
    }
    this.loadNotifications();
    this.intervalId = setInterval(() => this.loadNotifications(), 30000);
  }

  ngOnChanges() {}

  ngOnDestroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  loadNotifications() {
    if (!this.userId) return;
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.userId}`)
      .subscribe({
        next: (data) => {
          this.notifications = data ?? [];
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur chargement notifications:', err)
      });
  }

  toggleDropdown() {
    this.showDropdown = !this.showDropdown;
  }

  markAllAsRead() {
    if (!this.userId) return;
    this.http.put(`http://localhost:8080/api/notifications/user/${this.userId}/lire-tout`, {})
      .subscribe(() => {
        this.loadNotifications();
        this.showDropdown = false;
        this.allRead.emit();
      });
  }

  markAsRead(id: string) {
    this.http.put(`http://localhost:8080/api/notifications/${id}/lire`, {})
      .subscribe(() => this.loadNotifications());
  }

  onProfileClick() {
    this.showDropdown = false;
    this.navigateTo.emit('profile');
  }

  onNotifClick() {
    this.showDropdown = false;
    this.navigateTo.emit('notifications');
  }

  formatDate(date: string): string {
    const d = new Date(date);
    const now = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 1000 / 60);
    if (diff < 1) return 'À l\'instant';
    if (diff < 60) return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `Il y a ${Math.floor(diff / 1440)} jour(s)`;
  }

  getTypeIcon(type: string): string {
    switch (type) {
      case 'BIENVENUE': return '🎉';
      case 'RDV_EN_ATTENTE': return '📅';
      case 'RDV_CONFIRME': return '✅';
      case 'RDV_ANNULE': return '❌';
      default: return '🔔';
    }
  }

  getInitials(): string {
    return this.userName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'U';
  }
}