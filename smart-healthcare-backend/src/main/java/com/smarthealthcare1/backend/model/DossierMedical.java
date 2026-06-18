package com.smarthealthcare1.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Data
@Document(collection = "dossiers_medicaux")
public class DossierMedical {

    @Id
    private String id;

    private String patientId;
    private String patientNom;
    private String groupeSanguin;

    private String allergies;
    private String antecedents;
    private String traitementActuel;

    private String dateCreation;
    private String dateMiseAJour;
}