import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, timeout } from 'rxjs/operators';
import { SystemConfig, SystemConfigService } from '../../../shared/services/system-config.service';

@Component({
  selector: 'app-configuration-systeme',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './configuration-systeme.html',
  styleUrl: './configuration-systeme.css'
})
export class ConfigurationSystemeComponent implements OnInit {
  config: SystemConfig = this.getDefaultConfig();
  originalConfig: SystemConfig = this.getDefaultConfig();
  isSaving: boolean = false;

  days = [
    { key: 'lundi', label: 'Lundi' },
    { key: 'mardi', label: 'Mardi' },
    { key: 'mercredi', label: 'Mercredi' },
    { key: 'jeudi', label: 'Jeudi' },
    { key: 'vendredi', label: 'Vendredi' },
    { key: 'samedi', label: 'Samedi' },
    { key: 'dimanche', label: 'Dimanche' }
  ];

  durations = [15, 20, 30, 45, 60];

  toast: { message: string; type: 'success' | 'error' } | null = null;
  confirmModal: {
    title: string;
    message: string;
    icon: string;
    details: string[];
    onConfirm: () => void;
  } | null = null;

  constructor(
    private configService: SystemConfigService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() { this.loadConfig(); }

  getDefaultConfig(): SystemConfig {
    return {
      delaiAnnulation: 24,
      heureOuverture: '08:00',
      heureFermeture: '17:00',
      joursActifs: { lundi: true, mardi: true, mercredi: true, jeudi: true, vendredi: true, samedi: false, dimanche: false },
      dureeCreneau: 30,
      modeMaintenance: false,
      messageMaintenance: 'La plateforme est temporairement en maintenance. Veuillez réessayer plus tard.',
      delaiAvantPriseRdv: 2,
      maxRdvActifsPatient: 2,
      sanctionsAbsence: 3,
      dureeBlocageAbsence: 6
    };
  }

  private cloneConfig(c: SystemConfig): SystemConfig {
    return { ...c, joursActifs: { ...(c.joursActifs || {}) } };
  }

  loadConfig() {
    this.configService.getConfig().pipe(timeout(8000)).subscribe({
      next: (data) => {
        this.config = this.normalizeConfig(data);
        this.originalConfig = this.cloneConfig(this.config);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.config = this.getDefaultConfig();
        this.originalConfig = this.cloneConfig(this.config);
        this.showToast(this.getErrorMessage('chargement', err), 'error');
        this.cdr.detectChanges();
      }
    });
  }

  private isDurationChanged(): boolean { return this.config.dureeCreneau !== this.originalConfig.dureeCreneau; }
  private isHoursChanged(): boolean {
    return this.config.heureOuverture !== this.originalConfig.heureOuverture
        || this.config.heureFermeture !== this.originalConfig.heureFermeture;
  }
  private isDaysChanged(): boolean {
    const cur = this.config.joursActifs || {};
    const orig = this.originalConfig.joursActifs || {};
    for (const d of this.days) { if (!!cur[d.key] !== !!orig[d.key]) return true; }
    return false;
  }
  private isRulesChanged(): boolean {
    return this.config.delaiAnnulation !== this.originalConfig.delaiAnnulation ||
           this.config.delaiAvantPriseRdv !== this.originalConfig.delaiAvantPriseRdv ||
           this.config.maxRdvActifsPatient !== this.originalConfig.maxRdvActifsPatient ||
           this.config.sanctionsAbsence !== this.originalConfig.sanctionsAbsence;
  }

  private buildChangeDetails(): string[] {
    const details: string[] = [];
    if (this.isDurationChanged())
      details.push(`Durée des créneaux : ${this.originalConfig.dureeCreneau} min → ${this.config.dureeCreneau} min`);
    if (this.isRulesChanged())
      details.push(`Mise à jour des règles de rendez-vous et des limites patients`);
    if (this.isHoursChanged())
      details.push(`Horaires : ${this.originalConfig.heureOuverture}-${this.originalConfig.heureFermeture} → ${this.config.heureOuverture}-${this.config.heureFermeture}`);
    if (this.isDaysChanged()) {
      const addedDays: string[] = [], removedDays: string[] = [];
      for (const d of this.days) {
        const wasActive = !!this.originalConfig.joursActifs[d.key];
        const isActive = !!this.config.joursActifs[d.key];
        if (!wasActive && isActive) addedDays.push(d.label);
        if (wasActive && !isActive) removedDays.push(d.label);
      }
      if (addedDays.length) details.push(`Jours ajoutés : ${addedDays.join(', ')}`);
      if (removedDays.length) details.push(`Jours retirés : ${removedDays.join(', ')}`);
    }
    return details;
  }

  saveConfig() {
    if (this.isSaving) return;
    if (!this.isTimeValid()) {
      this.showToast('Erreur: l\'heure de fermeture doit être après l\'heure d\'ouverture', 'error');
      return;
    }
    if (this.config.delaiAnnulation < 1) this.config.delaiAnnulation = 1;
    if (this.config.delaiAnnulation > 72) this.config.delaiAnnulation = 72;

    const needsNotification = this.isDurationChanged() || this.isHoursChanged() || this.isDaysChanged() || this.isRulesChanged();
    if (needsNotification) {
      this.openConfirmModal({
        title: '⚠️ Confirmer les modifications',
        message: 'Vous êtes sur le point de modifier des paramètres critiques. Une notification sera envoyée à tous les médecins.',
        icon: '🔔',
        details: this.buildChangeDetails(),
        onConfirm: () => { this.closeConfirmModal(); this.doSave(); }
      });
    } else {
      this.doSave();
    }
  }

  private doSave() {
    this.isSaving = true;
    this.cdr.detectChanges();
    this.configService.saveConfig(this.config).pipe(
      timeout(8000),
      finalize(() => { this.isSaving = false; this.cdr.detectChanges(); })
    ).subscribe({
      next: (saved) => {
        this.config = this.normalizeConfig(saved);
        this.originalConfig = this.cloneConfig(this.config);
        setTimeout(() => this.showToast('✅ Configuration sauvegardée — notifications envoyées aux médecins', 'success'), 300);
      },
      error: (err) => {
        console.error('Save config error:', err);
        this.showToast(this.getErrorMessage('sauvegarde', err), 'error');
      }
    });
  }

  resetConfig() {
    this.openConfirmModal({
      title: 'Réinitialiser la configuration',
      message: 'Voulez-vous vraiment restaurer les paramètres par défaut ? Toutes vos modifications non sauvegardées seront perdues.',
      icon: '↺', details: [],
      onConfirm: () => { this.config = this.getDefaultConfig(); this.closeConfirmModal(); this.showToast('Configuration réinitialisée', 'success'); }
    });
  }

  isTimeValid(): boolean { return this.config.heureFermeture > this.config.heureOuverture; }

  showToast(message: string, type: 'success' | 'error') {
    this.toast = { message, type };
    this.cdr.detectChanges();
    setTimeout(() => { if (this.toast?.message === message) { this.toast = null; this.cdr.detectChanges(); } }, 4000);
  }

  openConfirmModal(config: { title: string; message: string; icon: string; details: string[]; onConfirm: () => void }) {
    this.confirmModal = config; this.cdr.detectChanges();
  }
  closeConfirmModal() { this.confirmModal = null; this.cdr.detectChanges(); }

  private normalizeConfig(data: SystemConfig | null | undefined): SystemConfig {
    const defaults = this.getDefaultConfig();
    const merged = { ...defaults, ...(data || {}), joursActifs: { ...defaults.joursActifs, ...(data?.joursActifs || {}) } } as SystemConfig;
    merged.delaiAnnulation = Number(merged.delaiAnnulation);
    merged.dureeCreneau = Number(merged.dureeCreneau);
    merged.delaiAvantPriseRdv = Number(merged.delaiAvantPriseRdv || 2);
    merged.maxRdvActifsPatient = Number(merged.maxRdvActifsPatient || 2);
    merged.sanctionsAbsence = Number(merged.sanctionsAbsence || 3);
    return merged;
  }

  setDelaiAnnulation(val: number) { this.config.delaiAnnulation = val; }
  setDelaiPrise(val: number) { this.config.delaiAvantPriseRdv = val; }
  setSanctions(val: number) { this.config.sanctionsAbsence = val; }
  setActifs(val: number) { this.config.maxRdvActifsPatient = val; }

  private getErrorMessage(action: 'chargement' | 'sauvegarde', err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 401 || err.status === 403) return `Erreur: accès refusé pendant la ${action}.`;
      if (err.status === 0) return `Erreur: serveur indisponible pendant la ${action}.`;
      return `Erreur ${err.status}: échec de la ${action}.`;
    }
    return `Erreur: échec de la ${action}.`;
  }
}
