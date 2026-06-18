import { Component, OnInit, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-recherche',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './recherche.html',
  styleUrl: './recherche.css'
})
export class RechercheComponent implements OnInit {
  @Output() navigateToRdv = new EventEmitter<any>();

  medecins: any[] = [];
  filteredMedecins: any[] = [];
  searchSpecialite: string = '';
  searchLocation: string = '';

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.http.get<any[]>('http://localhost:8080/api/medecins').subscribe(data => {
      this.medecins = data.filter(m => m.statut === 'ACTIF');
      this.filteredMedecins = this.medecins;
      this.cdr.detectChanges();
    });
  }

  filterMedecins() {
    this.filteredMedecins = this.medecins.filter(m => {
      const matchSpec = m.specialite?.toLowerCase().includes(this.searchSpecialite.toLowerCase()) || this.searchSpecialite === '';
      const matchLoc = m.adresseCabinet?.toLowerCase().includes(this.searchLocation.toLowerCase()) || this.searchLocation === '';
      return matchSpec && matchLoc;
    });
  }

  prendrRdv(medecin: any) {
    this.navigateToRdv.emit(medecin);
  }

  getAvatarGradient(nom: string): string {
    const gradients = [
      'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
      'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
      'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
      'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)',
    ];
    const index = (nom?.charCodeAt(0) || 0) % gradients.length;
    return gradients[index];
  }
}