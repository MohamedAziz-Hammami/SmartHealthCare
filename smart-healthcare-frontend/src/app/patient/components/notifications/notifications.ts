import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css'
})
export class NotificationsComponent implements OnInit {
  notifications: any[] = [];
  userId: string = '';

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
  }

  loadNotifications() {
    if (!this.userId) return;
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.userId}`)
      .subscribe({
        next: (data) => {
          this.notifications = data;
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erreur chargement notifications:', err)
      });
  }

  markAsRead(id: string) {
    this.http.put(`http://localhost:8080/api/notifications/${id}/lire`, {})
      .subscribe(() => this.loadNotifications());
  }

  markAllAsRead() {
    if (!this.userId) return;
    this.http.put(`http://localhost:8080/api/notifications/user/${this.userId}/lire-tout`, {})
      .subscribe(() => this.loadNotifications());
  }

  get unreadCount(): number {
    return this.notifications.filter(n => !n.lu).length;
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
}