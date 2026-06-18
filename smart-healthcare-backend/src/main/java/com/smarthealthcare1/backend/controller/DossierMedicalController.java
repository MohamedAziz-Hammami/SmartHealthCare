package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.DossierMedical;
import com.smarthealthcare1.backend.repository.DossierMedicalRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Optional;

@RestController
@RequestMapping("/api/dossier-medical")
@CrossOrigin(origins = "http://localhost:4200")
public class DossierMedicalController {

    @Autowired
    private DossierMedicalRepository dossierMedicalRepository;

    // ─── GET dossier by patientId ───────────────────────────────
    @GetMapping("/patient/{patientId}")
    public ResponseEntity<DossierMedical> getByPatient(@PathVariable String patientId) {
        Optional<DossierMedical> dossier = dossierMedicalRepository.findByPatientId(patientId);
        return dossier.map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // ─── PUT update dossier by patientId ───────────────────────
    @PutMapping("/patient/{patientId}")
    public ResponseEntity<DossierMedical> updateByPatient(
            @PathVariable String patientId,
            @RequestBody DossierMedical updated) {

        Optional<DossierMedical> existing = dossierMedicalRepository.findByPatientId(patientId);

        DossierMedical dossier = existing.orElse(new DossierMedical());

        if (dossier.getPatientId() == null) {
            dossier.setPatientId(patientId);
            dossier.setDateCreation(LocalDate.now().toString());
        }

        dossier.setPatientNom(updated.getPatientNom());
        dossier.setGroupeSanguin(updated.getGroupeSanguin());
        dossier.setAllergies(updated.getAllergies());
        dossier.setAntecedents(updated.getAntecedents());
        dossier.setTraitementActuel(updated.getTraitementActuel());
        dossier.setDateMiseAJour(LocalDate.now().toString());

        DossierMedical saved = dossierMedicalRepository.save(dossier);
        return ResponseEntity.ok(saved);
    }
}