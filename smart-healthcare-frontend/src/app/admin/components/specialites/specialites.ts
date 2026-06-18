import { Component, OnInit, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

interface SpecialtyItem { id: string; name: string; doctorCount?: number; }
interface DoctorInfo  { id: string; nom: string; email: string; statut: string; }
interface RdvItem     { id: string; specialite: string; date: string; statut: string; }

interface SpecialtyDetail {
  spec: SpecialtyItem;
  doctors: DoctorInfo[];
  rdvThisMonth: number;
  loading: boolean;
}

@Component({
  selector: 'app-specialites',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './specialites.html',
  styleUrl: './specialites.css'
})
export class SpecialitesComponent implements OnInit {
  @Output() viewDoctorProfile = new EventEmitter<string>();

  private apiUrl   = 'http://localhost:8080/api/admin/specialties';
  private rdvUrl   = 'http://localhost:8080/api/admin/rdv';
  private usersUrl = 'http://localhost:8080/api/admin/users';

  // ── List state ──
  specialties: SpecialtyItem[] = [];
  filtered:    SpecialtyItem[] = [];
  searchTerm = '';
  loading    = false;

  // ── Add modal ──
  showAddModal = false;
  newSpecName  = '';
  saving       = false;
  addError     = '';

  // ── Inline edit ──
  editingId   : string | null = null;
  editingName = '';
  editLoading = false;

  // ── Delete confirm ──
  showConfirmModal = false;
  confirmSpecName  = '';
  confirmSpecId    = '';
  confirmDoctors   : DoctorInfo[] = [];
  loadingDoctors   = false;
  deleting         = false;

  // ── Detail panel ──
  selectedDetail: SpecialtyDetail | null = null;
  private allRdv: RdvItem[] = [];

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.loadSpecialites();
    this.loadAllRdv();
  }

  // ── SVG icons (same set as patient accueil) ──
  getSpecSvg(name: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(this._rawSvg(name));
  }

  private _rawSvg(name: string): string {
    if (!name) return this._svgDefault();
    const s = name.toLowerCase();
    const sn = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (sn.includes('cardio'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

    if (sn.includes('dent'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 4 6 7c0 1.5.5 3 1 4.5C8 14 8 17 9 20c.4 1.2 1 2 1.8 2 .8 0 1.2-.8 1.5-2l.7-4 .7 4c.3 1.2.7 2 1.5 2 .8 0 1.4-.8 1.8-2 1-3 1-6 2-8.5.5-1.5 1-3 1-4.5 0-3-3-5-6-5z"/></svg>`;

    if (sn.includes('derm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`;

    if (sn.includes('orthop'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">🦴</span>`;

    if (sn.includes('pediatr') || sn.includes('pediat') || sn === 'ped')
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="6"/><circle cx="6.5" cy="7.5" r="2.5"/><circle cx="17.5" cy="7.5" r="2.5"/><circle cx="10" cy="12" r="0.8" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="0.8" fill="currentColor" stroke="none"/><path d="M10 15.5c.5.8 1 1.2 2 1.2s1.5-.4 2-1.2"/></svg>`;

    if (sn.includes('general') || sn.includes('interne'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;

    if (sn.includes('gynec'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M12 13v8M9 18h6"/></svg>`;

    if (sn.includes('neuro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14Z"/></svg>`;

    if (sn.includes('ophtalm'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

    if (sn.includes('psychi') || sn.includes('psy'))
      return `<span style="font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;">💭</span>`;

    if (s.includes('orl'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M62 10 C74 16 82 30 82 48 C82 66 74 80 62 87 C56 91 50 90 47 86 C44 82 44 76 47 73"/><path d="M56 20 C65 26 70 38 70 50 C70 62 65 73 56 79"/><ellipse cx="44" cy="58" rx="6" ry="9" stroke-width="3.5" fill="currentColor" fill-opacity="0.2"/><path d="M36 50 C33 53 33 62 36 66 C38 68 44 68 44 65"/><path d="M47 86 C45 90 46 97 50 97 C54 97 56 91 54 86"/></svg>`;

    if (s.includes('urol'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 30 C10 35 9 43 10 51 C11 59 15 66 21 69 C25 71 29 69 30 65 C31 61 30 57 28 54 C27 51 27 47 28 44 C30 40 30 36 28 32 C25 27 18 26 14 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M28 43 C32 46 32 55 28 58" stroke-width="2.8"/><path d="M30 50 Q38 50 40 62 L40 78"/><path d="M86 30 C90 35 91 43 90 51 C89 59 85 66 79 69 C75 71 71 69 70 65 C69 61 70 57 72 54 C73 51 73 47 72 44 C70 40 70 36 72 32 C75 27 82 26 86 30 Z" fill="currentColor" fill-opacity="0.18"/><path d="M72 43 C68 46 68 55 72 58" stroke-width="2.8"/><path d="M70 50 Q62 50 60 62 L60 78"/><path d="M40 78 C40 90 44 96 50 96 C56 96 60 90 60 78" fill="currentColor" fill-opacity="0.18"/></svg>`;

    if (s.includes('endocrin'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="50" y1="5" x2="50" y2="30"/><path d="M35 42 Q50 38 65 42"/><ellipse cx="28" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M46 44 C44 48 44 52 46 58 C44 64 44 68 46 72"/><ellipse cx="72" cy="58" rx="20" ry="26" fill="currentColor" fill-opacity="0.2"/><path d="M54 44 C56 48 56 52 54 58 C56 64 56 68 54 72"/><circle cx="10" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="10" cy="64" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="50" r="4.5" fill="currentColor" stroke="none"/><circle cx="90" cy="64" r="4.5" fill="currentColor" stroke="none"/></svg>`;

    if (s.includes('rhumato'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="5" width="40" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M30 11 L20 11" stroke-width="3"/><path d="M70 11 L80 11" stroke-width="3"/><rect x="28" y="21" width="44" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M28 27 L18 27" stroke-width="3"/><path d="M72 27 L82 27" stroke-width="3"/><rect x="26" y="37" width="48" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><path d="M26 43 L16 43" stroke-width="3"/><path d="M74 43 L84 43" stroke-width="3"/><rect x="25" y="53" width="50" height="13" rx="5" fill="currentColor" fill-opacity="0.3" stroke-width="4.5"/><path d="M25 59.5 L13 59.5" stroke-width="3.5"/><path d="M75 59.5 L87 59.5" stroke-width="3.5"/><rect x="27" y="70" width="46" height="12" rx="5" fill="currentColor" fill-opacity="0.15"/><rect x="30" y="86" width="40" height="10" rx="5" fill="currentColor" fill-opacity="0.15"/></svg>`;

    if (s.includes('gastro'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><line x1="78" y1="8" x2="63" y2="24" stroke-width="8" stroke-linecap="round"/><path d="M63 24 C55 16 39 15 29 28 C19 41 21 64 29 76 C33 82 39 84 41 82 C41 86 39 92 33 92 C27 92 25 86 27 80 C29 74 35 72 39 76 C43 80 49 82 57 76 C65 68 69 54 67 40 C73 34 77 24 73 16 C70 10 65 10 63 16 C62 19 62 22 63 24 Z" fill="currentColor" fill-opacity="0.18"/></svg>`;

    if (s.includes('pneumo'))
      return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 8 L50 30"/><path d="M50 30 C50 30 42 32 36 38"/><path d="M50 30 C50 30 58 32 64 38"/><path d="M36 38 C28 42 20 50 18 60 C16 70 20 80 26 86 C30 90 35 91 39 89 C43 87 46 82 46 76 L46 42 C42 40 39 38 36 38 Z" fill="currentColor" fill-opacity="0.15"/><path d="M64 38 C72 42 80 50 82 60 C84 70 80 80 74 86 C70 90 65 91 61 89 C57 87 54 82 54 76 L54 42 C58 40 61 38 64 38 Z" fill="currentColor" fill-opacity="0.15"/></svg>`;

    if (s.includes('oncol'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/></svg>`;

    if (s.includes('hemato'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>`;

    if (s.includes('nephro'))
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C9 2 6 5 6 9c0 5 4 9 6 13 2-4 6-8 6-13 0-4-3-7-6-7z"/></svg>`;

    return this._svgDefault();
  }

  private _svgDefault(): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`;
  }

  // ── Load specialties ──
  loadSpecialites(): void {
    this.loading = true;
    this.http.get<SpecialtyItem[]>(this.apiUrl).subscribe({
      next: (data) => {
        this.specialties = (data || []).filter(d => d && d.name);
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
        this.loadDoctorCounts();
      },
      error: () => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadDoctorCounts(): void {
    this.http.get<any[]>(this.usersUrl).subscribe({
      next: (users) => {
        const medecins = (users || []).filter(u => u.role === 'MEDECIN');
        this.specialties.forEach(s => {
          s.doctorCount = medecins.filter(u => u.specialite === s.name).length;
        });
        this.filtered = [...this.filtered];
        this.cdr.detectChanges();
      }
    });
  }

  private loadAllRdv(): void {
    this.http.get<RdvItem[]>(this.rdvUrl).subscribe({
      next: (rdv) => { this.allRdv = rdv || []; }
    });
  }

  applyFilter(): void {
    const q = this.searchTerm.toLowerCase().trim();
    const collator = new Intl.Collator('fr', { sensitivity: 'base' });
    const sorted = [...this.specialties].sort((a, b) => collator.compare(a.name || '', b.name || ''));
    this.filtered = q
      ? sorted.filter(s => s.name.toLowerCase().includes(q))
      : sorted;
  }

  onSearch(): void { this.applyFilter(); }

  // ── Add ──
  openAdd(): void { this.newSpecName = ''; this.addError = ''; this.showAddModal = true; }
  closeAdd(): void { this.showAddModal = false; }

  addSpecialite(): void {
    const name = this.newSpecName.trim();
    if (!name) { this.addError = 'Le nom est requis.'; return; }
    if (this.specialties.some(s => s.name.toLowerCase() === name.toLowerCase())) {
      this.addError = 'Cette specialite existe deja.'; return;
    }
    this.saving = true;
    this.http.post<SpecialtyItem>(this.apiUrl, { name }).subscribe({
      next: (created) => {
        created.doctorCount = 0;
        this.specialties.push(created);
        this.applyFilter();
        this.saving = false; this.showAddModal = false;
        this.cdr.detectChanges();
      },
      error: () => { this.addError = "Erreur lors de l'ajout."; this.saving = false; this.cdr.detectChanges(); }
    });
  }

  // ── Edit ──
  startEdit(spec: SpecialtyItem, event: Event): void {
    event.stopPropagation();
    this.editingId = spec.id; this.editingName = spec.name;
  }
  cancelEdit(): void { this.editingId = null; }

  saveEdit(spec: SpecialtyItem): void {
    const name = this.editingName.trim();
    if (!name || name === spec.name) { this.editingId = null; return; }
    this.editLoading = true;
    this.http.patch<any>(`${this.apiUrl}/${spec.id}`, { name }).subscribe({
      next: () => {
        spec.name = name; this.editingId = null; this.editLoading = false;
        this.applyFilter(); this.cdr.detectChanges();
      },
      error: () => { this.editLoading = false; this.cdr.detectChanges(); }
    });
  }

  // ── Delete ──
  remove(spec: SpecialtyItem, event: Event): void {
    event.stopPropagation();
    this.confirmSpecName = spec.name; this.confirmSpecId = spec.id;
    this.confirmDoctors = []; this.loadingDoctors = true; this.showConfirmModal = true;
    this.cdr.detectChanges();
    this.http.get<DoctorInfo[]>(`${this.apiUrl}/${spec.id}/doctors`).subscribe({
      next: (docs) => { this.confirmDoctors = docs || []; this.loadingDoctors = false; this.cdr.detectChanges(); },
      error: () => { this.confirmDoctors = []; this.loadingDoctors = false; this.cdr.detectChanges(); }
    });
  }

  cancelDelete(): void {
    this.showConfirmModal = false; this.confirmSpecName = ''; this.confirmSpecId = '';
    this.confirmDoctors = []; this.deleting = false;
  }

  confirmDelete(cascade: boolean): void {
    if (this.deleting) return;
    this.deleting = true; this.cdr.detectChanges();
    const endpoint = cascade
      ? `${this.apiUrl}/${this.confirmSpecId}/cascade`
      : `${this.apiUrl}/${this.confirmSpecId}`;
    this.http.delete(endpoint).subscribe({
      next: () => {
        const id = this.confirmSpecId;
        this.specialties = this.specialties.filter(s => s.id !== id);
        if (this.selectedDetail?.spec.id === id) this.selectedDetail = null;
        this.applyFilter();
        this.showConfirmModal = false; this.confirmSpecName = ''; this.confirmSpecId = '';
        this.confirmDoctors = []; this.deleting = false;
        this.cdr.detectChanges();
      },
      error: () => { this.deleting = false; this.cdr.detectChanges(); }
    });
  }

  // ── Detail modal ──
  openDetail(spec: SpecialtyItem): void {
    if (this.editingId) return;
    this.selectedDetail = { spec, doctors: [], rdvThisMonth: 0, loading: true };
    this.http.get<DoctorInfo[]>(`${this.apiUrl}/${spec.id}/doctors`).subscribe({
      next: (docs) => {
        if (this.selectedDetail?.spec.id === spec.id) {
          this.selectedDetail.doctors = docs || [];
          this.selectedDetail.rdvThisMonth = this.countRdvThisMonth(spec.name);
          this.selectedDetail.loading = false;
          this.cdr.detectChanges();
        }
      },
      error: () => {
        if (this.selectedDetail?.spec.id === spec.id) {
          this.selectedDetail.loading = false; this.cdr.detectChanges();
        }
      }
    });
  }

  closeDetail(): void { this.selectedDetail = null; }

  startEditFromDetail(spec: SpecialtyItem, event: Event): void {
    event.stopPropagation();
    this.editingId = spec.id;
    this.editingName = spec.name;
  }

  removeFromDetail(spec: SpecialtyItem, event: Event): void {
    event.stopPropagation();
    this.remove(spec, event);
  }

  private countRdvThisMonth(specName: string): number {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    return this.allRdv.filter(r => {
      if (r.specialite !== specName || !r.date) return false;
      const d = new Date(r.date);
      return d.getFullYear() === y && (d.getMonth() + 1) === m;
    }).length;
  }

  getSpecColorClass(name: string): string {
    if (!name) return 'spc-default';
    const s = name.toLowerCase();
    const sn = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (sn.includes('cardio'))  return 'spc-cardio';
    if (sn.includes('neuro'))   return 'spc-neuro';
    if (sn.includes('derm'))    return 'spc-derm';
    if (sn.includes('dent'))    return 'spc-dent';
    if (sn.includes('orthop'))  return 'spc-ortho';
    if (sn.includes('pediatr') || sn.includes('pediat') || sn === 'ped') return 'spc-ped';
    if (sn.includes('ophtalm')) return 'spc-opht';
    if (sn.includes('orl'))     return 'spc-orl';
    if (sn.includes('psychi') || sn.includes('psy')) return 'spc-psy';
    if (sn.includes('gynec'))   return 'spc-gynec';
    if (sn.includes('urol'))    return 'spc-urol';
    if (sn.includes('gastro'))  return 'spc-gastro';
    if (sn.includes('pneumo'))  return 'spc-pneumo';
    if (sn.includes('endocrin')) return 'spc-endoc';
    if (sn.includes('rhumato')) return 'spc-rhuma';
    if (sn.includes('oncol'))   return 'spc-onco';
    if (sn.includes('hemato'))  return 'spc-hemato';
    if (sn.includes('nephro'))  return 'spc-nephro';
    if (sn.includes('general') || sn.includes('interne')) return 'spc-general';
    if (sn.includes('chirurg')) return 'spc-chir';
    if (sn.includes('radio'))   return 'spc-radio';
    if (sn.includes('anesthes')) return 'spc-anesth';
    return 'spc-default';
  }
}