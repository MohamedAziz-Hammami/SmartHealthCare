package com.smarthealthcare1.backend.service;

import com.smarthealthcare1.backend.dto.LoginRequest;
import com.smarthealthcare1.backend.dto.LoginResponse;
import com.smarthealthcare1.backend.dto.RegisterRequest;
import com.smarthealthcare1.backend.model.DossierMedical;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.repository.DossierMedicalRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.security.JwtUtil;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.Optional;

@Service
public class AuthService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private DossierMedicalRepository dossierMedicalRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    // =========================
    // LOGIN
    // =========================
    public LoginResponse login(LoginRequest request) {

        Optional<User> userOptional = userRepository.findByEmail(request.getEmail());

        if (userOptional.isEmpty()) {
            return new LoginResponse(
                    false,
                    "Email ou mot de passe incorrect",
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }

        User user = userOptional.get();

        if (!passwordEncoder.matches(request.getMotDePasse(), user.getMotDePasse())) {
            return new LoginResponse(
                    false,
                    "Email ou mot de passe incorrect",
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }

        // BLOQUE = booking is suspended, but the patient can still log in and view their account.
        // Only EN_ATTENTE (doctor pending validation) and INACTIF (manually disabled) block login.
        if ("EN_ATTENTE".equals(user.getStatut())) {
            return new LoginResponse(
                    false,
                    "Votre compte est en attente de validation",
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }

        if ("INACTIF".equals(user.getStatut())) {
            return new LoginResponse(
                    false,
                    "Votre compte a été désactivé. Veuillez contacter l'administration.",
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }

        String token = jwtUtil.generateToken(user.getEmail(), user.getRole(), user.getId());

        return new LoginResponse(
                true,
                "Connexion réussie",
                user.getRole(),
                user.getNom(),
                user.getId(),
                user.getEmail(),
                user.getTelephone(),
                user.getDateNaissance(),
                user.getSexe(),
                user.getAdresse(),
                user.getGroupeSanguin(),
                user.getStatut(),
                token
        );
    }

    // =========================
    // REGISTER
    // =========================
    public LoginResponse register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            return new LoginResponse(
                    false,
                    "Cet email est déjà utilisé",
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }

        User user = new User();
        user.setNom(request.getNom());
        user.setEmail(request.getEmail());
        user.setMotDePasse(passwordEncoder.encode(request.getMotDePasse()));
        user.setTelephone(request.getTelephone());
        user.setSexe(request.getSexe());
        user.setDateNaissance(request.getDateNaissance());
        user.setRole(request.getRole().toUpperCase());

        if (request.getRole().equalsIgnoreCase("patient")) {
            user.setAdresse(request.getAdresse());
            user.setGroupeSanguin(request.getGroupeSanguin());
            user.setStatut("ACTIF");
        }

        if (request.getRole().equalsIgnoreCase("medecin")) {
            user.setSpecialite(request.getSpecialite());
            user.setAnneesExperience(request.getAnneesExperience());
            user.setAdresseCabinet(request.getAdresseCabinet());
            user.setDocumentProfessionnel(request.getDocumentProfessionnel());
            user.setStatut("EN_ATTENTE");
        }

        User savedUser = userRepository.save(user);

        // ── Auto-create DossierMedical for new patients ──────────
        if (request.getRole().equalsIgnoreCase("patient")) {
            DossierMedical dossier = new DossierMedical();
            dossier.setPatientId(savedUser.getId());
            dossier.setPatientNom(savedUser.getNom());
            dossier.setGroupeSanguin(savedUser.getGroupeSanguin());
            dossier.setAllergies("");
            dossier.setAntecedents("");
            dossier.setTraitementActuel("");
            dossier.setDateCreation(LocalDate.now().toString());
            dossier.setDateMiseAJour(LocalDate.now().toString());
            dossierMedicalRepository.save(dossier);
        }

        sendWelcomeNotification(savedUser);

        String message = request.getRole().equalsIgnoreCase("medecin")
                ? "Demande envoyée! Validation dans 24-48h"
                : "Compte créé avec succès!";

        String token = "ACTIF".equals(savedUser.getStatut())
            ? jwtUtil.generateToken(savedUser.getEmail(), savedUser.getRole(), savedUser.getId())
            : null;

        return new LoginResponse(
                true,
                message,
                savedUser.getRole(),
                savedUser.getNom(),
                savedUser.getId(),
                savedUser.getEmail(),
                savedUser.getTelephone(),
                savedUser.getDateNaissance(),
                savedUser.getSexe(),
                savedUser.getAdresse(),
                savedUser.getGroupeSanguin(),
                savedUser.getStatut(),
                token
        );
    }

    // =========================
    // WELCOME NOTIFICATION
    // =========================
    private void sendWelcomeNotification(User user) {

        String civilite = "Homme".equalsIgnoreCase(user.getSexe()) ? "M." : "Mme";

        Notification notif = new Notification();
        notif.setUserId(user.getId());
        notif.setTitre("🎉 Bienvenue sur Smart Healthcare !");
        notif.setMessage(
                "Bienvenue " + civilite + " " + user.getNom() +
                        " ! Nous sommes ravis de vous accueillir sur Smart Healthcare. " +
                        "Votre santé est notre priorité. Vous pouvez dès maintenant rechercher un médecin et prendre rendez-vous en toute simplicité."
        );
        notif.setType("BIENVENUE");

        notificationRepository.save(notif);
    }
}