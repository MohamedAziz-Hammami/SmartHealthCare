package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.model.Prescription;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.repository.PrescriptionRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/prescriptions")
@CrossOrigin(origins = "http://localhost:4200")
public class PrescriptionController {

    @Autowired
    private PrescriptionRepository prescriptionRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private UserRepository userRepository;

    // Get all prescriptions for a patient
    @GetMapping("/patient/{patientId}")
    public List<Prescription> getByPatient(@PathVariable String patientId, @RequestParam(required = false) String type) {
        List<Prescription> list;
        if (type != null && !type.isBlank()) {
            list = prescriptionRepository.findByPatientIdAndType(patientId, type);
        } else {
            list = prescriptionRepository.findByPatientIdAndTypeNot(patientId, "draft_suggestion");
        }
        for (Prescription p : list) {
            userRepository.findById(p.getPatientId()).ifPresent(u -> p.setPatientNom(u.getNom()));
        }
        return list;
    }

    // Get all prescriptions written by a doctor
    @GetMapping("/medecin/{medecinId}")
    public List<Prescription> getByMedecin(@PathVariable String medecinId, @RequestParam(required = false) String type) {
        List<Prescription> list;
        if (type != null && !type.isBlank()) {
            list = prescriptionRepository.findByMedecinIdAndType(medecinId, type);
        } else {
            list = prescriptionRepository.findByMedecinIdAndTypeNot(medecinId, "draft_suggestion");
        }

        // Universal Resolution
        List<User> patients = userRepository.findByRole("PATIENT");
        java.util.Map<String, String> nameMap = new java.util.HashMap<>();
        for (User p : patients) {
            nameMap.put(p.getId(), p.getNom());
        }

        for (Prescription p : list) {
            String pid = p.getPatientId();
            if (pid != null && nameMap.containsKey(pid)) {
                p.setPatientNom(nameMap.get(pid));
            }
        }
        return list;
    }

    // Get prescription for a specific RDV
    @GetMapping("/rdv/{rdvId}")
    public List<Prescription> getByRdv(@PathVariable String rdvId, @RequestParam(required = false) String type) {
        if (type != null && !type.isBlank()) {
            return prescriptionRepository.findByRdvIdAndType(rdvId, type);
        }
        return prescriptionRepository.findByRdvId(rdvId);
    }

    // Doctor creates a prescription
    @PostMapping
    public Prescription createPrescription(@RequestBody Prescription prescription) {
        // Set today's date
        prescription.setDate(LocalDate.now().toString());

        if (prescription.getType() == null || prescription.getType().isBlank()) {
            prescription.setType("sent");
        }

        Prescription saved = prescriptionRepository.save(prescription);

        if (!"draft_suggestion".equalsIgnoreCase(prescription.getType())) {
            // Notify the patient only for sent prescriptions
            Notification notif = new Notification();
            notif.setUserId(prescription.getPatientId());
            notif.setTitre("💊 Nouvelle ordonnance disponible");
            notif.setMessage("Dr. " + prescription.getMedecinNom() +
                " vous a rédigé une ordonnance. Consultez la section 'Mes Ordonnances' pour la voir.");
            notif.setType("ORDONNANCE");
            notificationRepository.save(notif);
        }

        return saved;
    }

    // Delete a prescription
    @DeleteMapping("/{id}")
    public void deletePrescription(@PathVariable String id) {
        prescriptionRepository.deleteById(id);
    }

    // Update prescription title (for drafts)
    @PutMapping("/{id}/titre")
    public Prescription updateTitre(@PathVariable String id, @RequestBody java.util.Map<String, String> payload) {
        Prescription prescription = prescriptionRepository.findById(id).orElse(null);
        if (prescription != null && payload.containsKey("titre")) {
            prescription.setTitre(payload.get("titre"));
            return prescriptionRepository.save(prescription);
        }
        return prescription;
    }

    // Convert a draft suggestion into a sent prescription
    @PutMapping("/{id}/send")
    public Prescription sendDraft(@PathVariable String id) {
        Prescription prescription = prescriptionRepository.findById(id).orElse(null);
        if (prescription == null) return null;

        prescription.setType("sent");
        prescription.setDate(LocalDate.now().toString());
        Prescription saved = prescriptionRepository.save(prescription);

        Notification notif = new Notification();
        notif.setUserId(prescription.getPatientId());
        notif.setTitre("💊 Nouvelle ordonnance disponible");
        notif.setMessage("Dr. " + prescription.getMedecinNom() +
            " vous a rédigé une ordonnance. Consultez la section 'Mes Ordonnances' pour la voir.");
        notif.setType("ORDONNANCE");
        notificationRepository.save(notif);

        return saved;
    }
}