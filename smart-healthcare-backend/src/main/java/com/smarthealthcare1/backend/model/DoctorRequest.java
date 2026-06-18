package com.smarthealthcare1.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Data
@Document(collection = "doctor_requests")
public class DoctorRequest {

    @Id
    private String id;

    private String medecinId;
    private String medecinNom;

    // Type of request: "CONGE", "PROFIL", "DEROGATION_HORAIRE", "DUREE_CRENEAU"
    private String type;

    // Details stored as a flexible object:
    // CONGE:            { "dateDebut": "2026-06-10", "dateFin": "2026-06-20", "motif": "Vacances" }
    // PROFIL:           { "nouvelleSpecialite": "Dermatologie" }
    // DEROGATION_HORAIRE: { "date": "2026-06-15", "heureDebut": "08:00", "heureFin": "20:00", "motif": "Garde" }
    // DUREE_CRENEAU:    { "nouvelleDuree": 60 }
    private Object details;

    // Status: "EN_ATTENTE", "APPROUVE", "REFUSE"
    private String status = "EN_ATTENTE";

    // Admin feedback or reason for rejection
    private String commentaireAdmin;

    private LocalDateTime dateCreation = LocalDateTime.now();
    private LocalDateTime dateTraitement;
}
