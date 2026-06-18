package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.DossierMedical;
import com.smarthealthcare1.backend.model.Prescription;
import com.smarthealthcare1.backend.model.RendezVous;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.DossierMedicalRepository;
import com.smarthealthcare1.backend.repository.PrescriptionRepository;
import com.smarthealthcare1.backend.repository.RendezVousRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Map;
import java.util.Optional;
import java.util.List;

@RestController
@RequestMapping("/api/patients")
@CrossOrigin(origins = "http://localhost:4200")
public class PatientController {

    @Autowired private UserRepository userRepository;
    @Autowired private MongoTemplate mongoTemplate;
    @Autowired private RendezVousRepository rendezVousRepository;
    @Autowired private PrescriptionRepository prescriptionRepository;
    @Autowired private DossierMedicalRepository dossierMedicalRepository;

    @GetMapping("/{id}")
    public ResponseEntity<?> getPatientById(@PathVariable String id) {
        return userRepository.findById(id)
            .map(u -> ResponseEntity.ok((Object) u))
            .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/{id}/profil")
    public ResponseEntity<?> updateProfil(@PathVariable String id, @RequestBody Map<String, Object> updates) {
        Optional<User> opt = userRepository.findById(id);
        if (opt.isEmpty()) return ResponseEntity.status(404).body("Patient introuvable");
        User user = opt.get();

        boolean nameChanged = false;
        String newNom = null;
        String oldNom = user.getNom();

        if (updates.containsKey("nom")) {
            newNom = (String) updates.get("nom");
            if (newNom != null && !newNom.trim().isEmpty() && !newNom.equals(oldNom)) {
                // Check limits/cooldown...
                if (user.getNameChangeCount() >= 3) return ResponseEntity.status(400).body("Limite atteinte (3/3).");
                if (user.getLastIdentityUpdate() != null) {
                    long days = java.time.temporal.ChronoUnit.DAYS.between(user.getLastIdentityUpdate(), LocalDateTime.now());
                    if (days < 90) return ResponseEntity.status(400).body("Attendez encore " + (90-days) + " jours.");
                }
                user.setNom(newNom);
                user.setNameChangeCount(user.getNameChangeCount() + 1);
                user.setLastIdentityUpdate(LocalDateTime.now());
                if (user.getNameHistory() == null) user.setNameHistory(new ArrayList<>());
                user.getNameHistory().add(String.format("Nom modifié de '%s' à '%s' le %s", oldNom, newNom, LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))));
                nameChanged = true;
            }
        }

        // Other fields...
        if (updates.containsKey("telephone")) user.setTelephone((String) updates.get("telephone"));
        if (updates.containsKey("adresse")) user.setAdresse((String) updates.get("adresse"));
        if (updates.containsKey("groupeSanguin") && (user.getGroupeSanguin() == null || user.getGroupeSanguin().isEmpty())) user.setGroupeSanguin((String) updates.get("groupeSanguin"));
        if (updates.containsKey("sexe") && (user.getSexe() == null || user.getSexe().isEmpty())) user.setSexe((String) updates.get("sexe"));
        if (updates.containsKey("dateNaissance") && (user.getDateNaissance() == null || user.getDateNaissance().isEmpty())) user.setDateNaissance((String) updates.get("dateNaissance"));

        User savedUser = userRepository.save(user);

        if (nameChanged) {
            // THE DEFINITIVE BRUTE-FORCE CASCADE
            String finalNewNom = newNom;
            
            // 1. Update EVERY RDV for this patient
            Update u = new Update().set("patientNom", finalNewNom);
            mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "rendezvous");
            mongoTemplate.updateMulti(new Query(Criteria.where("patientNom").is(oldNom)), u, "rendezvous");

            // 2. Update EVERY Prescription
            mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "prescriptions");
            mongoTemplate.updateMulti(new Query(Criteria.where("patientNom").is(oldNom)), u, "prescriptions");

            // 3. Update EVERY Dossier
            mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "dossiers_medicaux");
            mongoTemplate.updateMulti(new Query(Criteria.where("patientNom").is(oldNom)), u, "dossiers_medicaux");
            
            System.out.println("[FINAL-FIX] Forced name update to: " + finalNewNom);
        }

        return ResponseEntity.ok(savedUser);
    }

    @GetMapping("/fix-all-identities")
    public ResponseEntity<?> fixAllIdentities() {
        List<User> patients = userRepository.findByRole("PATIENT");
        int updatedCount = 0;
        for (User p : patients) {
            String id = p.getId();
            String nom = p.getNom();
            Update u = new Update().set("patientNom", nom);
            updatedCount += mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "rendezvous").getModifiedCount();
            updatedCount += mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "prescriptions").getModifiedCount();
            updatedCount += mongoTemplate.updateMulti(new Query(Criteria.where("patientId").is(id)), u, "dossiers_medicaux").getModifiedCount();
        }
        return ResponseEntity.ok("Fixed " + updatedCount + " records globally.");
    }
}
