import { Component, OnInit, AfterViewInit, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import Chart from 'chart.js/auto';

@Component({
  selector: 'app-supervision-rdv',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './supervision-rdv.html',
  styleUrl: './supervision-rdv.css'
})
export class SupervisionRdvComponent implements OnInit, AfterViewInit {
  rdvList: any[] = [];
  filteredRdv: any[] = [];
  filterRange: string = 'year'; // 'year', 'month', 'week', 'today', 'all', 'custom'
  
  // Custom Filters
  customYear: number | string = new Date().getFullYear();
  customMonth: number | string = '';
  customDay: number | string = '';
  yearsList = [2024, 2025, 2026, 2027, 2028];
  monthsList = [
    { val: 0, lbl: 'Janvier' }, { val: 1, lbl: 'Février' }, { val: 2, lbl: 'Mars' },
    { val: 3, lbl: 'Avril' }, { val: 4, lbl: 'Mai' }, { val: 5, lbl: 'Juin' },
    { val: 6, lbl: 'Juillet' }, { val: 7, lbl: 'Août' }, { val: 8, lbl: 'Septembre' },
    { val: 9, lbl: 'Octobre' }, { val: 10, lbl: 'Novembre' }, { val: 11, lbl: 'Décembre' }
  ];
  daysList = Array.from({length: 31}, (_, i) => i + 1);

  loading = false;
  
  // Dashboard Stats
  totalRdv = 0;
  totalMonth = 0;
  totalConfirmed = 0;
  totalPending = 0;
  totalCancelled = 0;
  lastUpdate = '—';
  peakMonthText = 'Aucun';

  donutChart: any;
  lineChart: any;
  specialtiesData: { name: string, count: number, percent: number, color: string }[] = [];

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private sanitizer: DomSanitizer) {}

  ngOnInit() {
    this.updateLastUpdate();
    this.loadRdv();
  }

  ngAfterViewInit() {
    this.initCharts();
  }

  updateLastUpdate() {
    const d = new Date();
    this.lastUpdate = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  loadRdv() {
    this.loading = true;
    this.http.get<any[]>('http://localhost:8080/api/admin/rendezvous').subscribe({
      next: (data) => {
        this.rdvList = this.normalizeRdv(data || []);
        this.applyFilters();
        this.loading = false;
        this.updateLastUpdate();
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadRdvFromMedecins();
      }
    });
  }

  loadRdvFromMedecins() {
    this.http.get<any[]>('http://localhost:8080/api/medecins').subscribe({
      next: (medecins) => {
        const ids = (medecins || []).map(m => m.id || m._id).filter(Boolean).slice(0, 30);
        if (ids.length === 0) {
          this.rdvList = [];
          this.loading = false;
          this.applyFilters();
          this.cdr.detectChanges();
          return;
        }
        let pending = ids.length;
        const all: any[] = [];
        ids.forEach(medecinId => {
          this.http.get<any[]>(`http://localhost:8080/api/rendezvous/medecin/${medecinId}`).subscribe({
            next: (rdvs) => {
              const medecin = (medecins || []).find(m => (m.id || m._id) === medecinId);
              (rdvs || []).forEach((r: any) => {
                all.push({
                  ...r,
                  medecinNom: medecin?.nom,
                  specialite: r.specialite || medecin?.specialite
                });
              });
              pending--;
              if (pending <= 0) {
                const seen = new Set<string>();
                this.rdvList = this.normalizeRdv(all).filter(r => {
                  const key = `${r.id || r.dateRdv || r.date}-${r.medecinId || r.medecin?.id}-${r.patientId || r.patient?.id}`;
                  if (seen.has(key)) return false;
                  seen.add(key);
                  return true;
                });
                this.loading = false;
                this.updateLastUpdate();
                this.applyFilters();
                this.cdr.detectChanges();
              }
            },
            error: () => {
              pending--;
              if (pending <= 0) {
                this.rdvList = this.normalizeRdv(all);
                this.loading = false;
                this.updateLastUpdate();
                this.applyFilters();
                this.cdr.detectChanges();
              }
            }
          });
        });
      },
      error: () => {
        this.rdvList = [];
        this.filteredRdv = [];
        this.loading = false;
        this.updateLastUpdate();
        this.applyFilters();
        this.cdr.detectChanges();
      }
    });
  }

  normalizeRdv(arr: any[]): any[] {
    return arr.map(r => ({
      ...r,
      patientNom: r.patientNom || r.patient?.nom,
      medecinNom: r.medecinNom || (r.medecin?.nom ? 'Dr. ' + r.medecin.nom : null),
      specialite: r.specialite || r.medecin?.specialite || 'Non spécifié'
    }));
  }

  setFilterRange(range: string) {
    this.filterRange = range;
    this.applyFilters();
  }

  applyFilters() {
    let list = [...this.rdvList];
    const now = new Date();

    // Range Filter
    list = list.filter(r => {
      const d = new Date(r.dateRdv || r.date || r.createdAt);
      if (!d || isNaN(d.getTime())) return true; // Keep invalid dates to avoid hiding data
      
      if (this.filterRange === 'year') {
        return d.getFullYear() === now.getFullYear();
      }
      if (this.filterRange === 'month') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      if (this.filterRange === 'week') {
         // Simplified week check: past 7 days and next 7 days
         const diff = Math.abs(now.getTime() - d.getTime());
         return diff <= 7 * 24 * 60 * 60 * 1000;
      }
      if (this.filterRange === 'today') {
        return d.toDateString() === now.toDateString();
      }
      if (this.filterRange === 'custom') {
        if (this.customYear !== '' && d.getFullYear() !== Number(this.customYear)) return false;
        if (this.customMonth !== '' && d.getMonth() !== Number(this.customMonth)) return false;
        if (this.customDay !== '' && d.getDate() !== Number(this.customDay)) return false;
        return true;
      }
      return true; // 'all'
    });

    this.filteredRdv = list;
    this.updateStats();
    
    // Defer chart update slightly to allow Angular to render canvas if it was hidden
    setTimeout(() => {
      this.updateCharts();
    }, 50);
    
    this.cdr.detectChanges();
  }

  updateStats() {
    this.totalRdv = this.filteredRdv.length;
    this.totalConfirmed = 0;
    this.totalPending = 0;
    this.totalCancelled = 0;
    this.totalMonth = 0;

    const counts: { [key: string]: number } = {};
    const now = new Date();

    this.filteredRdv.forEach(r => {
      const s = (r.statut || '').toUpperCase();
      if (s === 'CONFIRME') this.totalConfirmed++;
      else if (s === 'EN_ATTENTE') this.totalPending++;
      else if (s === 'ANNULE') this.totalCancelled++;

      const d = new Date(r.dateRdv || r.date || r.createdAt);
      if (d && !isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        this.totalMonth++;
      }

      const spec = r.specialite || r.medecin?.specialite || 'Médecine Générale'; // Fallback
      counts[spec] = (counts[spec] || 0) + 1;
    });

    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    
    this.specialtiesData = sorted.map((name) => {
      const count = counts[name];
      return {
        name,
        count,
        percent: this.totalRdv > 0 ? Math.round((count / this.totalRdv) * 100) : 0,
        color: this.getSpecColor(name)
      };
    }).slice(0, 7); // top 7 max
  }

  initCharts() {
    const donutCtx = document.getElementById('specialtyDonutChart') as HTMLCanvasElement;
    if (donutCtx) {
      this.donutChart = new Chart(donutCtx, {
        type: 'doughnut',
        data: {
          labels: [],
          datasets: [{
            data: [],
            backgroundColor: [],
            borderWidth: 2,
            borderColor: '#111827',
            hoverOffset: 12,
            hoverBorderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '72%',
          layout: { padding: 10 },
          plugins: { legend: { display: false }, tooltip: { enabled: true } }
        }
      });
    }

    const lineCtx = document.getElementById('evolutionLineChart') as HTMLCanvasElement;
    if (lineCtx) {
      this.lineChart = new Chart(lineCtx, {
        type: 'line',
        data: {
          labels: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'],
          datasets: [{
            label: 'Rendez-vous',
            data: [0,0,0,0,0,0,0,0,0,0,0,0],
            borderColor: '#06b6d4',
            backgroundColor: 'rgba(6, 182, 212, 0.1)',
            borderWidth: 3,
            tension: 0.4,
            fill: true,
            pointBackgroundColor: '#111827',
            pointBorderColor: '#06b6d4',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', stepSize: 10 } },
            x: { grid: { display: false }, ticks: { color: '#94a3b8' } }
          },
          plugins: { legend: { display: false }, tooltip: { enabled: true } }
        }
      });
    }

    // Trigger initial render
    setTimeout(() => {
      this.updateCharts();
    }, 200);
  }

  updateCharts() {
    if (this.donutChart) {
      this.donutChart.data.labels = this.specialtiesData.map(s => s.name);
      this.donutChart.data.datasets[0].data = this.specialtiesData.map(s => s.count);
      this.donutChart.data.datasets[0].backgroundColor = this.specialtiesData.map(s => s.color);
      this.donutChart.update();
    }

    if (this.lineChart) {
      const monthlyData = [0,0,0,0,0,0,0,0,0,0,0,0];
      const nowYear = new Date().getFullYear();
      this.filteredRdv.forEach(r => {
        const d = new Date(r.dateRdv || r.date || r.createdAt);
        if (d && !isNaN(d.getTime()) && d.getFullYear() === nowYear) {
          monthlyData[d.getMonth()] += 1;
        }
      });
      
      this.lineChart.data.datasets[0].data = monthlyData;
      this.lineChart.update();

      // Find peak month
      const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
      let maxVal = 0;
      let maxIdx = -1;
      monthlyData.forEach((val, idx) => {
        if (val > maxVal) { maxVal = val; maxIdx = idx; }
      });
      if (maxIdx >= 0) {
        this.peakMonthText = `${months[maxIdx]} 2026 (${maxVal} RDV)`;
      } else {
        this.peakMonthText = 'Aucun';
      }
    }
  }

  getSpecColor(specialite: string): string {
    if (!specialite) return '#667eea';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return '#ff6b6b';
    if (s.includes('dent')) return '#00c6fb';
    if (s.includes('derm')) return '#ff8c42';
    if (s.includes('pǟdiatr') || s.includes('pediatr')) return '#ffca28';
    if (s.includes('gǟnǟral') || s.includes('general') || s.includes('interne')) return '#43e97b';
    if (s.includes('gynǟc') || s.includes('gynec')) return '#f06292';
    if (s.includes('neuro')) return '#7c4dff';
    if (s.includes('ophtalm')) return '#ce93d8';
    if (s.includes('orthop')) return '#26c6da';
    if (s.includes('psychi')) return '#90a4ae';
    if (s.includes('orl')) return '#ffd54f';
    if (s.includes('urol')) return '#42a5f5';
    if (s.includes('endocrin')) return '#ffca28';
    if (s.includes('rhumato')) return '#7986cb';
    if (s.includes('gastro')) return '#ff8a65';
    if (s.includes('pneumo')) return '#80deea';
    if (s.includes('oncol')) return '#e91e63';
    if (s.includes('radio')) return '#b0bec5';
    if (s.includes('anest')) return '#5c6bc0';
    if (s.includes('chirur')) return '#78909c';
    if (s.includes('allergo')) return '#aed581';
    if (s.includes('infectio')) return '#66bb6a';
    if (s.includes('nǟphro') || s.includes('nephro')) return '#ff7043';
    if (s.includes('hǟmato') || s.includes('hemato')) return '#ef5350';
    return '#667eea'; // spec-default
  }
}
