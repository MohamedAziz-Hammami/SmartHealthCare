package com.smarthealthcare1.backend.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import java.time.LocalDate;
import java.util.List;

@Document(collection = "rendezvous")
public class RendezVous {
    @Id
    private String id;
    private String patientId;
    private String patientNom;
    private String medecinId;
    private String medecinNom;
    private String specialite;
    private LocalDate date;
    private String heure;
    private String statut; // EN_ATTENTE, CONFIRME, ANNULE
    private String motif;
    private String lieu;
    private String noteMedecin; // for proposed reports or confirmations

    // Previous proposed date/time
    private LocalDate oldDate;
    private String oldHeure;

    // AI fields
    private String aiDiagnosis;
    private Double aiConfidence;
    private List<String> symptomsReported;
    private boolean shareAiDiagnosis = false;

    // Getters and Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getPatientId() { return patientId; }
    public void setPatientId(String patientId) { this.patientId = patientId; }

    public String getPatientNom() { return patientNom; }
    public void setPatientNom(String patientNom) { this.patientNom = patientNom; }

    public String getMedecinId() { return medecinId; }
    public void setMedecinId(String medecinId) { this.medecinId = medecinId; }

    public String getMedecinNom() { return medecinNom; }
    public void setMedecinNom(String medecinNom) { this.medecinNom = medecinNom; }

    public String getSpecialite() { return specialite; }
    public void setSpecialite(String specialite) { this.specialite = specialite; }

    public LocalDate getDate() { return date; }
    public void setDate(LocalDate date) { this.date = date; }

    public String getHeure() { return heure; }
    public void setHeure(String heure) { this.heure = heure; }

    public String getStatut() { return statut; }
    public void setStatut(String statut) { this.statut = statut; }

    public String getMotif() { return motif; }
    public void setMotif(String motif) { this.motif = motif; }

    public String getLieu() { return lieu; }
    public void setLieu(String lieu) { this.lieu = lieu; }

    public String getNoteMedecin() { return noteMedecin; }
    public void setNoteMedecin(String noteMedecin) { this.noteMedecin = noteMedecin; }

    public LocalDate getOldDate() { return oldDate; }
    public void setOldDate(LocalDate oldDate) { this.oldDate = oldDate; }

    public String getOldHeure() { return oldHeure; }
    public void setOldHeure(String oldHeure) { this.oldHeure = oldHeure; }

    // AI Getters and Setters
    public String getAiDiagnosis() { return aiDiagnosis; }
    public void setAiDiagnosis(String aiDiagnosis) { this.aiDiagnosis = aiDiagnosis; }

    public Double getAiConfidence() { return aiConfidence; }
    public void setAiConfidence(Double aiConfidence) { this.aiConfidence = aiConfidence; }

    public List<String> getSymptomsReported() { return symptomsReported; }
    public void setSymptomsReported(List<String> symptomsReported) { this.symptomsReported = symptomsReported; }

    public boolean isShareAiDiagnosis() { return shareAiDiagnosis; }
    public void setShareAiDiagnosis(boolean shareAiDiagnosis) { this.shareAiDiagnosis = shareAiDiagnosis; }
}