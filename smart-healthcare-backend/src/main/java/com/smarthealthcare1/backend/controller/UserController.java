package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
@CrossOrigin(origins = "http://localhost:4200")
public class UserController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    // ── Change password (any role) ──
    @PutMapping("/{id}/change-password")
    public ResponseEntity<?> changePassword(
            @PathVariable String id,
            @RequestBody Map<String, String> body) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Utilisateur introuvable"));

        String currentPassword = body.get("currentPassword");
        String newPassword     = body.get("newPassword");

        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getMotDePasse())) {
            return ResponseEntity.status(400).body("Mot de passe actuel incorrect");
        }
        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.status(400).body("Le nouveau mot de passe doit contenir au moins 6 caractères");
        }

        user.setMotDePasse(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return ResponseEntity.ok("Mot de passe mis à jour");
    }

    // ── Delete own account (requires password confirmation) ──
    @DeleteMapping("/{id}/delete-self")
    public ResponseEntity<?> deleteSelf(
            @PathVariable String id,
            @RequestBody Map<String, String> body) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Utilisateur introuvable"));

        String password = body.get("password");
        if (password == null || !passwordEncoder.matches(password, user.getMotDePasse())) {
            return ResponseEntity.status(400).body("Mot de passe incorrect");
        }

        userRepository.deleteById(id);
        return ResponseEntity.ok("Compte supprimé");
    }

    // ── Get user by ID (for strike count display) ──
    @GetMapping("/{id}")
    public ResponseEntity<?> getUserById(@PathVariable String id) {
        return userRepository.findById(id)
                .map(u -> ResponseEntity.ok((Object) u))
                .orElse(ResponseEntity.notFound().build());
    }

    // ── Reset ban by ID (admin action) ──
    @PutMapping("/{id}/reset-ban")
    public ResponseEntity<?> resetBan(@PathVariable String id) {
        java.util.Optional<User> optUser = userRepository.findById(id);
        if (optUser.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        User user = optUser.get();
        if ("BLOQUE".equals(user.getStatut())) {
            user.setStatut("ACTIF");
        }
        user.setDateFinBlocage(null);
        user.setAbsencesNonJustifiees(0);
        userRepository.save(user);
        return ResponseEntity.ok(java.util.Map.of(
            "message", "Suspension levée avec succès",
            "id", user.getId(),
            "nom", user.getNom() != null ? user.getNom() : "",
            "statut", user.getStatut()
        ));
    }

    // ── Reset ban by email (useful when you don't have the MongoDB ID) ──
    @PostMapping("/reset-ban-by-email")
    public ResponseEntity<?> resetBanByEmail(@RequestBody Map<String, String> body) {
        String email = body.get("email");
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body("Email requis");
        }
        java.util.Optional<User> optUser = userRepository.findByEmail(email);
        if (optUser.isEmpty()) {
            return ResponseEntity.status(404).body("Utilisateur introuvable avec cet email");
        }
        User user = optUser.get();
        if ("BLOQUE".equals(user.getStatut())) {
            user.setStatut("ACTIF");
        }
        user.setDateFinBlocage(null);
        user.setAbsencesNonJustifiees(0);
        userRepository.save(user);
        return ResponseEntity.ok(java.util.Map.of(
            "message", "Suspension levée avec succès pour " + user.getNom(),
            "id", user.getId(),
            "statut", user.getStatut()
        ));
    }
}
