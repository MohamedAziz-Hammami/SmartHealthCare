package com.smarthealthcare1.backend.dto;

import lombok.Data;
import lombok.AllArgsConstructor;

@Data
@AllArgsConstructor
public class LoginResponse {
    private boolean success;
    private String message;
    private String role;
    private String nom;
    private String userId;
    private String email;
    private String telephone;
    private String dateNaissance;
    private String sexe;
    private String adresse;
    private String groupeSanguin;
    private String statut;
    private String token;
}