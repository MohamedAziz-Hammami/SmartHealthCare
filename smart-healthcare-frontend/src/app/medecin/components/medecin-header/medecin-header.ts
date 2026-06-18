import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ChangeDetectorRef, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-medecin-header',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule],
  templateUrl: './medecin-header.html',
  styleUrl: './medecin-header.css'
})
export class MedecinHeaderComponent implements OnInit, OnDestroy {
  @Input() userName: string = '';
  @Input() userSpecialite: string = '';

  // Tells the dashboard to navigate to the notifications page
  @Output() navigateTo = new EventEmitter<string>();
  @Output() allRead = new EventEmitter<void>();

  notifications: any[] = [];
  showDropdown: boolean = false;
  userId: string = '';
  private intervalId: any;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      if (user.role !== 'MEDECIN') return;
      this.userId = user.userId || user.id || user._id || '';
    }
    this.loadNotifications();
    this.intervalId = setInterval(() => this.loadNotifications(), 30000);
  }

  ngOnDestroy() { if (this.intervalId) clearInterval(this.intervalId); }

  loadNotifications() {
    if (!this.userId) return;
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.userId}`)
      .subscribe({
        next: (data) => {
          this.notifications = data || [];
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur notifications:', err)
      });
  }

  get unreadCount(): number { return this.notifications.filter(n => !n.lu).length; }

  toggleDropdown() { this.showDropdown = !this.showDropdown; }

  // Navigate to the full notifications page
  goToNotifPage() {
    this.showDropdown = false;
    this.navigateTo.emit('notifications');
  }

  // Click a specific notif: mark read then go to notifications page
  onNotifClick(notif: any) {
    if (!notif.lu) {
      this.markAsRead(notif.id || notif._id);
    }
    this.goToNotifPage();
  }

  markAllAsRead() {
    if (!this.userId) return;
    this.http.put(`http://localhost:8080/api/notifications/user/${this.userId}/lire-tout`, {})
      .subscribe(() => {
        this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
        this.showDropdown = false;
        this.cdr.detectChanges();
        this.allRead.emit();
      });
  }

  markAsRead(id: string) {
    if (!id) return;
    this.http.put(`http://localhost:8080/api/notifications/${id}/lire`, {})
      .subscribe(() => this.loadNotifications());
  }

  getCleanName(): string { return (this.userName || '').replace(/^Dr\.\s*/i, '').trim(); }

  getInitials(): string {
    const clean = this.getCleanName();
    return clean.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'DR';
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (diff < 1) return "À l'instant";
    if (diff < 60) return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `Il y a ${Math.floor(diff / 1440)} jour(s)`;
  }

  getTypeIcon(type: string): string {
    const icons: any = {
      'BIENVENUE': '🎉', 'RDV_EN_ATTENTE': '📅', 'RDV_DEMANDE': '📅',
      'RDV_CONFIRME': '✅', 'RDV_ANNULE': '❌', 'PRESCRIPTION': '💊',
      'MESSAGE': '💬', 'SYSTEM': '🔔'
    };
    return icons[type] || '🔔';
  }
}