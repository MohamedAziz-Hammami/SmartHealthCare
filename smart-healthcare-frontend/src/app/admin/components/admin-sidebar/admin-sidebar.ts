import { Component, Output, EventEmitter, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-admin-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-sidebar.html',
  styleUrl: './admin-sidebar.css'
})
export class AdminSidebarComponent implements OnChanges {
  @Output() sectionChange = new EventEmitter<string>();
  @Input() currentSection: string = 'dashboard';
  @Input() pendingMedecinsCount: number = 0;
  @Input() unreadCount: number = 0;

  activeSection: string = 'dashboard';

  ngOnChanges(changes: SimpleChanges) {
    if (changes['currentSection']) {
      this.activeSection = this.currentSection;
    }
  }

  navigate(section: string) {
    this.activeSection = section;
    this.sectionChange.emit(section);
  }
}
