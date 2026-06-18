import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, ViewEncapsulation, ElementRef, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { SystemConfigService, SystemConfig } from '../../../shared/services/system-config.service';

@Component({
  selector: 'app-doctor-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [DatePipe],
  templateUrl: './doctor-modal.component.html',
  styleUrl: './doctor-modal.component.css',
  encapsulation: ViewEncapsulation.None
})
export class DoctorModalComponent implements OnChanges, OnInit {
  @Input() doctor: any = null;
  @Input() isVisible: boolean = false;
  @Input() originRect!: DOMRect | null;
  @Output() closeModal = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  @Output() bookAppointment = new EventEmitter<any>();

  upcomingDispos: any[] = [];
  activeTab: string = 'dispo'; // 'dispo' | 'avis'

  disposLoading = false;

  doctorRatings: any[] = [];
  ratingsLoading = false;
  patientId: string = '';

  // Update Form State
  showUpdateForm: boolean = false;
  updateStars: number = 0;
  hoverStars: number = 0;
  updateComment: string = '';
  updateAnonymous: boolean = false;
  updatingRating: boolean = false;
  ratingSubmitted: boolean = false;

  sysConfig: SystemConfig | null = null;

  constructor(
    private sanitizer: DomSanitizer,
    private datePipe: DatePipe,
    private elementRef: ElementRef,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private configService: SystemConfigService
  ) {}

  ngOnInit() {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      this.patientId = user.userId || user.id || user._id || '';
    }
    if (this.originRect) {
      const el = this.elementRef.nativeElement;
      el.style.setProperty('--start-x', `${this.originRect.left}px`);
      el.style.setProperty('--start-y', `${this.originRect.top}px`);
      el.style.setProperty('--start-w', `${this.originRect.width}px`);
      el.style.setProperty('--start-h', `${this.originRect.height}px`);
    }
    this.configService.getConfig().subscribe(cfg => {
      this.sysConfig = cfg;
      if (this.doctor) {
        this.loadRealDispos();
      }
      this.cdr.detectChanges();
    });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['doctor'] && this.doctor) {
      this.loadRealDispos();
      this.loadDoctorRatings();
    }
  }

  close() {
    this.closed.emit();
    this.closeModal.emit();
  }

  onOverlayClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('dm-overlay')) {
      this.close();
    }
  }

  onBookAppointment() {
    this.bookAppointment.emit({ medecin: this.doctor });
  }

  onSeeAll(dateStr: string) {
    this.bookAppointment.emit({ medecin: this.doctor, date: dateStr });
  }

  onSlotClick(dateStr: string, slot: string) {
    this.bookAppointment.emit({ medecin: this.doctor, date: dateStr, slot: slot });
  }

  loadRealDispos() {
    this.upcomingDispos = [];
    this.disposLoading = true;
    const id = this.doctor?.id;
    if (!id) { this.disposLoading = false; return; }

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    this.http.get<any[]>(`http://localhost:8080/api/disponibilites/medecin/${id}`).subscribe({
      next: (dispos) => {
        // Fetch doctor's appointments to cross-filter
        this.http.get<any[]>(`http://localhost:8080/api/rendezvous/medecin/${id}`).subscribe({
          next: (rdvs) => {
            this.disposLoading = false;
            if (!dispos || dispos.length === 0) { 
              this.upcomingDispos = []; 
              this.cdr.detectChanges();
              return; 
            }

            const activeRdvs = rdvs.filter(r => r.statut !== 'ANNULE');
            const delayHours = this.sysConfig?.delaiAvantPriseRdv ?? 0;
            const minTime = now.getTime() + (delayHours * 60 * 60 * 1000);

            this.upcomingDispos = dispos
              .filter(d => {
                if (!d.date || d.date < today || !d.creneaux || d.creneaux.length === 0) return false;
                const dateObj = d.date.includes('T') ? new Date(d.date) : new Date(d.date + 'T00:00:00');
                return dateObj.getDay() !== 0; // Exclude Sundays
              })
              .sort((a, b) => a.date.localeCompare(b.date))
              .map(d => {
                let filteredCreneaux = this.filterSlotsByDuration(d.creneaux);
                
                // Filter slots by minTime AND check if already booked
                filteredCreneaux = filteredCreneaux.filter(slot => {
                  // 1. Check Lead Time
                  const slotTimeStr = slot.includes(':') ? slot : `${slot}:00`;
                  const slotDate = new Date(`${d.date.split('T')[0]}T${slotTimeStr}:00`);
                  if (slotDate.getTime() <= minTime) return false;

                  // 2. Check if slot is already taken by a confirmed/pending RDV
                  const isTaken = activeRdvs.some(r => {
                    const rDate = r.date.split('T')[0];
                    const dDate = d.date.split('T')[0];
                    return rDate === dDate && r.heure === slot;
                  });
                  
                  return !isTaken;
                });

                return { date: d.date, creneaux: filteredCreneaux };
              })
              .filter(d => d.creneaux.length > 0)
              .slice(0, 4);

            this.cdr.detectChanges();
          },
          error: () => {
             this.disposLoading = false;
             this.cdr.detectChanges();
          }
        });
      },
      error: () => { 
        this.disposLoading = false; 
        this.upcomingDispos = []; 
        this.cdr.detectChanges();
      }
    });
  }

  formatDispoDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('T')[0].split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    if (d.getTime() === today.getTime()) return "AUJOURD'HUI";
    if (d.getTime() === tomorrow.getTime()) return "DEMAIN";
    
    const jours = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    return `${jours[d.getDay()]} ${d.getDate()} ${mois[d.getMonth()]}`;
  }

  getSlotEnd(startTime: string): string {
    if (!startTime || !this.sysConfig) return startTime;
    const duration = this.sysConfig.dureeCreneau || 30;
    const [h, m] = startTime.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return startTime;
    
    let totalMin = h * 60 + m + duration;
    const endH = Math.floor(totalMin / 60) % 24;
    const endM = totalMin % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  }

  getMemberYear(dateStr: string): string {
    if (!dateStr) return '2025';
    return new Date(dateStr).getFullYear().toString();
  }

  filterSlotsByDuration(slots: string[]): string[] {
    if (!slots || slots.length === 0 || !this.sysConfig) return slots;
    const duration = this.sysConfig.dureeCreneau || 30;
    const sorted = [...slots].sort();
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const [startH, startM] = first.split(':').map(Number);
    const [endH, endM] = last.split(':').map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;
    const generated: string[] = [];
    let current = startTotal;
    while (current <= endTotal) {
      const h = Math.floor(current / 60);
      const m = current % 60;
      generated.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      current += duration;
    }
    return generated;
  }

  getHeroGradient(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio')) return 'linear-gradient(145deg, #ff6b6b 0%, #c0392b 100%)';
    if (s.includes('dent')) return 'linear-gradient(145deg, #e8f8ff 0%, #4facfe 55%, #00c6fb 100%)';
    if (s.includes('derm')) return 'linear-gradient(145deg, #fff0e6 0%, #ff8c42 45%, #c94b0a 100%)';
    if (s.includes('péd') || s.includes('ped')) return 'linear-gradient(145deg, #fff9c4 0%, #ffca28 45%, #ff8f00 100%)';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'linear-gradient(145deg, #e8f5e9 0%, #43e97b 50%, #0ba360 100%)';
    if (s.includes('gynéc') || s.includes('gynec')) return 'linear-gradient(145deg, #fce4ec 0%, #f06292 50%, #ad1457 100%)';
    if (s.includes('neuro')) return 'linear-gradient(145deg, #ede7f6 0%, #7c4dff 40%, #311b92 100%)';
    if (s.includes('ophtalm')) return 'linear-gradient(145deg, #f3e5f5 0%, #ce93d8 40%, #7b1fa2 100%)';
    if (s.includes('orthop')) return 'linear-gradient(145deg, #e0f7fa 0%, #26c6da 50%, #00695c 100%)';
    if (s.includes('psychi')) return 'linear-gradient(145deg, #eceff1 0%, #90a4ae 50%, #455a64 100%)';
    if (s.includes('orl')) return 'linear-gradient(145deg, #fff8e1 0%, #ffd54f 50%, #f57f17 100%)';
    if (s.includes('urol')) return 'linear-gradient(145deg, #e3f2fd 0%, #42a5f5 50%, #0d47a1 100%)';
    if (s.includes('endocrin')) return 'linear-gradient(145deg, #fff8e1 0%, #ffca28 45%, #e65100 100%)';
    if (s.includes('rhumato')) return 'linear-gradient(145deg, #e8eaf6 0%, #7986cb 50%, #283593 100%)';
    if (s.includes('gastro')) return 'linear-gradient(145deg, #fff3e0 0%, #ff8a65 50%, #bf360c 100%)';
    if (s.includes('pneumo')) return 'linear-gradient(145deg, #e0f7fa 0%, #80deea 45%, #006064 100%)';
    if (s.includes('oncol')) return 'linear-gradient(145deg, #fce4ec 0%, #e91e63 50%, #880e4f 100%)';
    if (s.includes('radio')) return 'linear-gradient(145deg, #f3f3f3 0%, #b0bec5 40%, #263238 100%)';
    if (s.includes('anest')) return 'linear-gradient(145deg, #e8eaf6 0%, #5c6bc0 45%, #1a237e 100%)';
    if (s.includes('chirur')) return 'linear-gradient(145deg, #eceff1 0%, #78909c 45%, #263238 100%)';
    if (s.includes('allergo')) return 'linear-gradient(145deg, #f1f8e9 0%, #aed581 45%, #33691e 100%)';
    if (s.includes('infectio')) return 'linear-gradient(145deg, #e8f5e9 0%, #66bb6a 45%, #1b5e20 100%)';
    if (s.includes('néphro') || s.includes('nephro')) return 'linear-gradient(145deg, #fbe9e7 0%, #ff7043 45%, #bf360c 100%)';
    if (s.includes('hémato') || s.includes('hemato')) return 'linear-gradient(145deg, #ffebee 0%, #ef5350 45%, #7f0000 100%)';
    
    return 'linear-gradient(145deg, #a18cd1 0%, #667eea 50%, #764ba2 100%)';
  }

  getHeroColorLight(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio')) return 'rgba(255, 75, 75, 0.15)';
    if (s.includes('dent')) return 'rgba(0, 198, 251, 0.15)';
    if (s.includes('derm')) return 'rgba(255, 140, 66, 0.15)';
    if (s.includes('péd') || s.includes('ped')) return 'rgba(255, 202, 40, 0.15)';
    if (s.includes('général') || s.includes('general')) return 'rgba(0, 198, 255, 0.15)';
    if (s.includes('gynéc') || s.includes('gynec')) return 'rgba(255, 128, 171, 0.15)';
    if (s.includes('neuro')) return 'rgba(179, 136, 255, 0.15)';
    return 'rgba(255, 255, 255, 0.1)';
  }

  getExpTier(years: number): { cssClass: string; label: string } {
    const y = years || 0;
    if (y >= 20) return { cssClass: 'tier-legend', label: 'LEGEND' };
    if (y >= 15) return { cssClass: 'tier-master', label: 'MASTER' };
    if (y >= 10) return { cssClass: 'tier-gold', label: 'GOLD' };
    if (y >= 6) return { cssClass: 'tier-expert', label: 'EXPERT' };
    if (y >= 3) return { cssClass: 'tier-confirm', label: 'CONFIRMÉ' };
    return { cssClass: 'tier-debut', label: 'DÉBUTANT' };
  }

  getSpecClass(specialite: string): string {
    if (!specialite) return 'spec-default';
    const s = specialite.toLowerCase();
    if (s.includes('cardio')) return 'spec-cardio';
    if (s.includes('dent')) return 'spec-dentiste';
    if (s.includes('derm')) return 'spec-dermato';
    if (s.includes('péd') || s.includes('ped')) return 'spec-pediatre';
    if (s.includes('général') || s.includes('general') || s.includes('interne')) return 'spec-generaliste';
    if (s.includes('gynéc') || s.includes('gynec')) return 'spec-gyneco';
    if (s.includes('neuro')) return 'spec-neuro';
    if (s.includes('ophtalm')) return 'spec-ophtalmo';
    if (s.includes('orthop')) return 'spec-ortho';
    if (s.includes('psychi')) return 'spec-psy';
    if (s.includes('orl')) return 'spec-orl';
    if (s.includes('urol')) return 'spec-uro';
    if (s.includes('endocrin')) return 'spec-endocrino';
    if (s.includes('rhumato')) return 'spec-rhumato';
    if (s.includes('gastro')) return 'spec-gastro';
    if (s.includes('pneumo')) return 'spec-pneumo';
    if (s.includes('oncol')) return 'spec-onco';
    if (s.includes('radio')) return 'spec-radio';
    if (s.includes('anest')) return 'spec-anesth';
    if (s.includes('chirur')) return 'spec-chirurgie';
    if (s.includes('allergo')) return 'spec-allergo';
    if (s.includes('infectio')) return 'spec-infectio';
    if (s.includes('néphro') || s.includes('nephro')) return 'spec-nephro';
    if (s.includes('hémato') || s.includes('hemato')) return 'spec-hemato';
    return 'spec-default';
  }

  getSpecIcon(specialite: string): SafeHtml {
    const defaultSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
    if (!specialite) return this.sanitizer.bypassSecurityTrustHtml(defaultSvg);
    const s = specialite.toLowerCase();

    let rawSvg = defaultSvg;

    if (s.includes('cardio')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    else if (s.includes('dent')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>`;
    else if (s.includes('derm')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;
    else if (s.includes('péd') || s.includes('ped')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/><circle cx="10" cy="12" r="0.8" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="0.8" fill="currentColor" stroke="none"/><path d="M10 15.5c.5.8 1 1.2 2 1.2s1.5-.4 2-1.2"/></svg>`;
    else if (s.includes('général') || s.includes('general') || s.includes('interne')) rawSvg = defaultSvg;
    else if (s.includes('gynéc') || s.includes('gynec')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>`;
    else if (s.includes('neuro')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;
    else if (s.includes('ophtalm')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    else if (s.includes('orthop')) rawSvg = `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">🦴</span>`;
    else if (s.includes('psychi')) rawSvg = `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">💭</span>`;
    else if (s.includes('orl')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73" fill="none"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79" fill="none"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/><path d="M36 50 C33 53 33 62 36 66 C38 68 44 68 44 65" fill="none"/><path d="M47 86 C45 90 46 97 50 97 C54 97 56 91 54 86" fill="none"/></svg>`;
    else if (s.includes('urol')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M28 43 C32 46 32 55 28 58" stroke-width="2.8"/><path d="M30 50 Q38 50 40 62 L40 78"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M72 43 C68 46 68 55 72 58" stroke-width="2.8"/><path d="M70 50 Q62 50 60 62 L60 78"/><path d="M40 78 C40 90 44 96 50 96 C56 96 60 90 60 78" fill="currentColor" fill-opacity="0.18"/></svg>`;
    else if (s.includes('endocrin')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42" fill="none"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72" fill="none"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72" fill="none"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;
    else if (s.includes('rhumato')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3" stroke-linecap="round"/><path d="M70 11 L80 11" stroke-width="3" stroke-linecap="round"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3" stroke-linecap="round"/><path d="M72 27 L82 27" stroke-width="3" stroke-linecap="round"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3" stroke-linecap="round"/><path d="M74 43 L84 43" stroke-width="3" stroke-linecap="round"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5" stroke-linecap="round"/><path d="M75 59.5 L87 59.5" stroke-width="3.5" stroke-linecap="round"/><line x1="12" y1="54" x2="7" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="12" y1="65" x2="7" y2="70" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="54" x2="93" y2="49" stroke-width="2.2" stroke-linecap="round"/><line x1="88" y1="65" x2="93" y2="70" stroke-width="2.2" stroke-linecap="round"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M27 76 L17 76" stroke-width="3" stroke-linecap="round"/><path d="M73 76 L83 76" stroke-width="3" stroke-linecap="round"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/><line x1="33" y1="17" x2="67" y2="17" stroke-width="1.2" opacity="0.4"/><line x1="31" y1="33" x2="69" y2="33" stroke-width="1.2" opacity="0.4"/><line x1="29" y1="49" x2="71" y2="49" stroke-width="1.2" opacity="0.4"/><line x1="28" y1="66" x2="72" y2="66" stroke-width="1.2" opacity="0.4"/><line x1="30" y1="82" x2="70" y2="82" stroke-width="1.2" opacity="0.4"/></svg>`;
    else if (s.includes('gastro')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/><path d="M23 50 C31 47 39 49 42 56" stroke-width="2.2" opacity="0.8"/><path d="M23 64 C31 61 39 63 42 70" stroke-width="2.2" opacity="0.8"/></svg>`;
    else if (s.includes('pneumo')) rawSvg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 8 L50 30"/><path d="M50 30 C50 30 42 32 36 38"/><path d="M50 30 C50 30 58 32 64 38"/><path d="M36 38 C28 42 20 50 18 60 C16 70 20 80 26 86 C30 90 35 91 39 89 C43 87 46 82 46 76 L46 42 C42 40 39 38 36 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M21 66 C30 62 40 66 44 78" stroke-width="2.2" opacity="0.7"/><path d="M64 38 C72 42 80 50 82 60 C84 70 80 80 74 86 C70 90 65 91 61 89 C57 87 54 82 54 76 L54 42 C58 40 61 38 64 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M79 66 C70 62 60 66 56 78" stroke-width="2.2" opacity="0.7"/><path d="M78 52 C70 50 60 51 56 58" stroke-width="1.8" opacity="0.5"/></svg>`;
    else if (s.includes('oncol')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>`;
    else if (s.includes('radio')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h6M3 15h6M13 7h5M13 12h5M13 17h5"/></svg>`;
    else if (s.includes('anest')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2h4v6l3 3-3 3v6h-4v-6l-3-3 3-3V2z"/></svg>`;
    else if (s.includes('chirur')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/></svg>`;
    else if (s.includes('allergo')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`;
    else if (s.includes('infectio')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>`;
    else if (s.includes('néphro') || s.includes('nephro')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 5 6 9c0 5 4 9 6 13 2-4 6-8 6-13 0-4-3-7-6-7z"/></svg>`;
    else if (s.includes('hémato') || s.includes('hemato')) rawSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>`;

    return this.sanitizer.bypassSecurityTrustHtml(rawSvg);
  }

  loadDoctorRatings() {
    if (!this.doctor?.id) return;
    this.ratingsLoading = true;
    this.http.get<any[]>(`http://localhost:8080/api/ratings/medecin/${this.doctor.id}`).subscribe({
      next: (ratings) => {
        this.doctorRatings = (ratings || [])
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 10);
        this.ratingsLoading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.ratingsLoading = false; this.cdr.detectChanges(); }
    });
  }

  getStarsArray(n: number): number[] {
    return [1,2,3,4,5];
  }

  isStarFilled(star: number, rating: number): boolean {
    return star <= Math.round(rating);
  }

  formatRatingDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    return `${d.getDate()} ${mois[d.getMonth()]} ${d.getFullYear()}`;
  }

  getDisplayName(rating: any): string {
    if (rating.anonymous) return 'Patient Anonyme';
    return rating.patientNom || 'Patient';
  }

  getDisplayInitial(rating: any): string {
    if (rating.anonymous) return '?';
    return (rating.patientNom || 'P').charAt(0).toUpperCase();
  }

  getInitialBg(name: string): string {
    if (!name) return 'linear-gradient(135deg, #3b82f6, #2563eb)';
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const hues = [210, 260, 160, 330, 25, 280];
    const hue = hues[hash % hues.length];
    return `linear-gradient(135deg, hsl(${hue}, 75%, 60%), hsl(${hue}, 85%, 45%))`;
  }

  onUpdateRating(rating: any) {
    this.showUpdateForm = true;
    this.ratingSubmitted = false; // Reset success state
    this.updateStars = rating.stars || 0;
    this.updateComment = rating.comment || '';
    this.updateAnonymous = rating.anonymous || false;
    this.cdr.detectChanges();
  }

  getStarClass(star: number): string {
    const active = this.hoverStars || this.updateStars;
    return star <= active ? 'rating-star active' : 'rating-star';
  }

  setRatingStar(star: number) { this.updateStars = star; }
  setRatingHover(star: number) { this.hoverStars = star; }
  clearRatingHover() { this.hoverStars = 0; }

  getRatingLabel(stars: number): string {
    const labels: Record<number, string> = {
      1: 'Très insatisfait',
      2: 'Insatisfait',
      3: 'Correct',
      4: 'Satisfait',
      5: 'Excellent !'
    };
    return labels[stars] || 'Notez votre expérience';
  }

  getHeroGradientForPill(specialite: string): string {
    const s = (specialite || '').toLowerCase();
    if (s.includes('cardio'))   return 'linear-gradient(145deg, #ff6b6b, #c0392b)';
    if (s.includes('dent'))     return 'linear-gradient(145deg, #4facfe, #00c6fb)';
    if (s.includes('derm'))     return 'linear-gradient(145deg, #ff8c42, #c94b0a)';
    if (s.includes('péd') || s.includes('ped')) return 'linear-gradient(145deg, #ffca28, #ff8f00)';
    if (s.includes('général') || s.includes('general')) return 'linear-gradient(145deg, #43e97b, #0ba360)';
    if (s.includes('gynéc') || s.includes('gynec')) return 'linear-gradient(145deg, #f06292, #ad1457)';
    if (s.includes('neuro'))    return 'linear-gradient(145deg, #7c4dff, #311b92)';
    if (s.includes('ophtalm'))  return 'linear-gradient(145deg, #ce93d8, #7b1fa2)';
    if (s.includes('orthop'))   return 'linear-gradient(145deg, #26c6da, #00695c)';
    if (s.includes('gastro'))   return 'linear-gradient(145deg, #ff8a65, #bf360c)';
    return 'linear-gradient(145deg, #667eea, #764ba2)';
  }

  getRatingDistribution() {
    const counts = [0, 0, 0, 0, 0];
    if (this.doctorRatings.length > 0) {
      this.doctorRatings.forEach(r => {
        if (r.stars >= 1 && r.stars <= 5) counts[r.stars - 1]++;
      });
    }
    const total = this.doctorRatings.length || 1;
    return counts.reverse().map((c, i) => ({
      stars: 5 - i,
      count: c,
      percent: Math.round((c / total) * 100)
    }));
  }

  submitUpdateRating() {
    if (!this.updateStars || !this.doctor?.id || !this.patientId) return;
    this.updatingRating = true;

    const payload = {
      medecinId: this.doctor.id,
      patientId: this.patientId,
      patientNom: localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')!).nom : 'Patient',
      stars: this.updateStars,
      comment: this.updateComment || null,
      anonymous: this.updateAnonymous
    };

    this.http.post('http://localhost:8080/api/ratings', payload).subscribe({
      next: () => {
        this.updatingRating = false;
        this.ratingSubmitted = true;
        this.loadDoctorRatings(); // Refresh list
        this.cdr.detectChanges();
      },
      error: () => {
        this.updatingRating = false;
        this.cdr.detectChanges();
      }
    });
  }
}
