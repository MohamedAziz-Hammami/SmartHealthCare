package com.smarthealthcare1.backend.dto;

import lombok.Data;

@Data
public class RegisterRequest {
    private String nom;
    private String email;
    private String motDePasse;
    private String telephone;
    private String sexe;
    private String dateNaissance;
    private String role;

    // Patient specific
    private String adresse;
    private String groupeSanguin;

    // Medecin specific
    private String specialite;
    private Integer anneesExperience;
    private String adresseCabinet;
    private String documentProfessionnel;
}