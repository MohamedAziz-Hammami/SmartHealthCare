import { Component, Output, EventEmitter, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css'
})
export class SidebarComponent implements OnChanges {
  @Output() sectionChange = new EventEmitter<string>();
  @Input() currentSection: string = 'accueil';
  @Input() unreadCount: number = 0;

  activeSection: string = 'accueil';

  menuItems = [
    { id: 'accueil',     icon: '🏠', label: 'Accueil'              },
    { id: 'rdv',         icon: '📅', label: 'Prise de Rendez-vous' },
    { id: 'ordonnances', icon: '💊', label: 'Mes Ordonnances'       },
    { id: 'historique',  icon: '📋', label: 'Historique Médical'    },
    { id: 'diagnostic',  icon: '🤖', label: 'Diagnostic IA'         }
  ];

  settingsItems = [
    { id: 'notifications', icon: '🔔', label: 'Notifications' },
    { id: 'profile',       icon: '⚙️', label: 'Mon Profil'    },
    { id: 'logout',        icon: '🚪', label: 'Déconnexion'   }
  ];

  ngOnChanges(changes: SimpleChanges) {
    if (changes['currentSection']) {
      this.activeSection = this.currentSection;
    }
  }

  selectSection(sectionId: string) {
    this.activeSection = sectionId;
    this.sectionChange.emit(sectionId);
  }
}