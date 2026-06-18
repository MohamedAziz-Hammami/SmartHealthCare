import { Component, Output, EventEmitter, Input, ViewEncapsulation, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-medecin-sidebar',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule],
  templateUrl: './medecin-sidebar.html',
  styleUrl: './medecin-sidebar.css'
})
export class MedecinSidebarComponent implements OnChanges {
  @Output() sectionChange = new EventEmitter<string>();
  @Input() currentSection: string = 'dashboard';
  @Input() unreadCount: number = 0;
  @Input() pendingRdvCount: number = 0;
  @Input() pendingRequestCount: number = 0;

  activeSection: string = 'dashboard';

  ngOnChanges(changes: SimpleChanges) {
    if (changes['currentSection']) {
      this.activeSection = this.currentSection;
    }
  }

  navigate(section: string) {
    console.log('[SIDEBAR] Emitting sectionChange:', section);
    this.activeSection = section;
    this.sectionChange.emit(section);
  }
}