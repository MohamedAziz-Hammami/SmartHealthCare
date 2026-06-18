package com.smarthealthcare1.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.util.HashMap;
import java.util.Map;

@Data
@Document(collection = "system_config")
public class SystemConfig {

    @Id
    private String id;

    private int delaiAnnulation;
    private String heureOuverture;
    private String heureFermeture;
    private Map<String, Boolean> joursActifs = new HashMap<>();
    private int dureeCreneau;
    private boolean modeMaintenance;
    private String messageMaintenance;

    // Nouvelles règles de RDV
    private int delaiAvantPriseRdv; // Délai minimum en heures avant de pouvoir prendre un créneau
    private int maxRdvActifsPatient; // Limite anti-spam de RDV actifs par patient
    private int sanctionsAbsence; // Limite d'absences avant blocage
    private int dureeBlocageAbsence; // Durée de suspension en mois
}
