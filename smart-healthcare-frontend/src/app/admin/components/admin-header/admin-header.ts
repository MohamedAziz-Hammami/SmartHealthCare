import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-admin-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-header.html',
  styleUrl: './admin-header.css'
})
export class AdminHeaderComponent implements OnInit, OnDestroy {
  @Input() adminNom: string = 'Admin';
  @Input() pendingCount: number = 0;

  @Output() navigateTo = new EventEmitter<string>();

  today: Date = new Date();
  showDropdown = false;
  notifications: any[] = [];
  userId = '';
  private intervalId: any;

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.userId = user.userId || user.id || user._id || '';
    }
    this.loadNotifications();
    this.intervalId = setInterval(() => this.loadNotifications(), 30000);
  }

  ngOnDestroy() {
    if (this.intervalId) clearInterval(this.intervalId);
  }

  loadNotifications() {
    const list: any[] = [];
    if (this.pendingCount > 0) {
      list.push({
        id: 'synthetic-pending',
        type: 'RDV_DEMANDE',
        titre: 'Nouvelles demandes de médecins',
        message: `${this.pendingCount} demande(s) en attente de validation. Cliquez pour traiter.`,
        dateEnvoi: new Date().toISOString(),
        lu: false,
        synthetic: true
      });
    }
    if (!this.userId) {
      this.notifications = list;
      this.cdr.detectChanges();
      return;
    }
    this.http.get<any[]>(`http://localhost:8080/api/notifications/user/${this.userId}`).subscribe({
      next: (data) => {
        this.notifications = [...list, ...(data || [])].sort((a, b) =>
          new Date(b.dateEnvoi || b.createdAt || 0).getTime() - new Date(a.dateEnvoi || a.createdAt || 0).getTime()
        );
        this.cdr.detectChanges();
      },
      error: () => {
        this.notifications = list;
        this.cdr.detectChanges();
      }
    });
  }

  get unreadCount(): number {
    return this.notifications.filter(n => !n.lu).length;
  }

  toggleDropdown() { this.showDropdown = !this.showDropdown; }

  goToNotifPage() {
    this.showDropdown = false;
    this.navigateTo.emit('notifications');
  }

  onNotifClick(notif: any) {
    if (notif?.synthetic) {
      this.navigateTo.emit('pending');
    } else {
      this.navigateTo.emit('notifications');
    }
    this.showDropdown = false;
  }

  markAllAsRead() {
    if (this.userId) {
      this.http.put(`http://localhost:8080/api/notifications/user/${this.userId}/lire-tout`, {}).subscribe();
    }
    this.notifications = this.notifications.map(n => ({ ...n, lu: true }));
    this.showDropdown = false;
    this.cdr.detectChanges();
  }

  getTypeIcon(type: string): string {
    if (type === 'RDV_DEMANDE' || type?.includes('MEDECIN')) return '⏳';
    if (type === 'RDV_CONFIRME') return '✅';
    if (type === 'BIENVENUE') return '🎉';
    return '🔔';
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (diff < 1) return "À l'instant";
    if (diff < 60) return `Il y a ${diff} min`;
    if (diff < 1440) return `Il y a ${Math.floor(diff / 60)}h`;
    return `Il y a ${Math.floor(diff / 1440)} jour(s)`;
  }

  getInitials(): string {
    return (this.adminNom || 'A').split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  }
}
