package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.DoctorRequest;
import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.model.RendezVous;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.DoctorRequestRepository;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.repository.RendezVousRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/doctor-requests")
@CrossOrigin(origins = "http://localhost:4200")
public class DoctorRequestController {

    @Autowired
    private DoctorRequestRepository doctorRequestRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RendezVousRepository rendezVousRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    // ── GET all requests (Admin) ──
    @GetMapping
    public List<DoctorRequest> getAllRequests() {
        return doctorRequestRepository.findAll();
    }

    // ── GET requests by status (Admin) ──
    @GetMapping("/status/{status}")
    public List<DoctorRequest> getByStatus(@PathVariable String status) {
        return doctorRequestRepository.findByStatus(status);
    }

    // ── GET requests by doctor (Medecin) ──
    @GetMapping("/medecin/{medecinId}")
    public List<DoctorRequest> getByMedecin(@PathVariable String medecinId) {
        return doctorRequestRepository.findByMedecinId(medecinId);
    }

    // ── POST: Doctor submits a new request ──
    @PostMapping
    public ResponseEntity<DoctorRequest> createRequest(@RequestBody DoctorRequest request) {
        request.setStatus("EN_ATTENTE");
        request.setDateCreation(LocalDateTime.now());
        DoctorRequest saved = doctorRequestRepository.save(request);

        // Notify the admin(s)
        List<User> admins = userRepository.findByRole("ADMIN");
        for (User admin : admins) {
            Notification notif = new Notification();
            notif.setUserId(admin.getId());
            notif.setTitre("📋 Nouvelle demande de Dr. " + request.getMedecinNom());
            notif.setMessage("Dr. " + request.getMedecinNom() + " a soumis une demande de type : " + formatType(request.getType()) + ". Veuillez la traiter depuis le tableau de bord.");
            notif.setType("DOCTOR_REQUEST");
            notif.setLu(false);
            notificationRepository.save(notif);
        }

        return ResponseEntity.ok(saved);
    }

    // ── PUT: Admin approves or rejects a request ──
    @PutMapping("/{id}/status")
    public ResponseEntity<DoctorRequest> updateStatus(
            @PathVariable String id,
            @RequestBody Map<String, String> body) {

        Optional<DoctorRequest> opt = doctorRequestRepository.findById(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        DoctorRequest req = opt.get();
        String newStatus = body.get("status"); // "APPROUVE" or "REFUSE"
        String comment = body.getOrDefault("commentaire", "");

        req.setStatus(newStatus);
        req.setCommentaireAdmin(comment);
        req.setDateTraitement(LocalDateTime.now());
        doctorRequestRepository.save(req);

        // ── Execute business logic on approval ──
        if ("APPROUVE".equals(newStatus)) {
            handleApproval(req);
        }

        // ── Notify the doctor of the decision ──
        String emoji = "APPROUVE".equals(newStatus) ? "✅" : "❌";
        String decision = "APPROUVE".equals(newStatus) ? "approuvée" : "refusée";
        Notification notif = new Notification();
        notif.setUserId(req.getMedecinId());
        notif.setTitre(emoji + " Demande " + decision + " : " + formatType(req.getType()));
        notif.setMessage("Votre demande de type \"" + formatType(req.getType()) + "\" a été " + decision + " par l'administration."
                + (comment.isEmpty() ? "" : " Commentaire : " + comment));
        notif.setType("DOCTOR_REQUEST_UPDATE");
        notif.setLu(false);
        notificationRepository.save(notif);

        return ResponseEntity.ok(req);
    }

    // ── DELETE a request (Doctor cancels pending request) ──
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteRequest(@PathVariable String id) {
        doctorRequestRepository.deleteById(id);
        return ResponseEntity.ok().build();
    }

    // ── Business Logic on Approval ──
    private void handleApproval(DoctorRequest req) {
        switch (req.getType()) {
            case "CONGE" -> handleLeaveApproval(req);
            case "DUREE_CRENEAU" -> handleSlotDurationApproval(req);
            // DEROGATION_HORAIRE: Admin approves, doctor still manually sets slots in Planning
        }
    }

    @SuppressWarnings("unchecked")
    private void handleLeaveApproval(DoctorRequest req) {
        try {
            Map<String, Object> details = (Map<String, Object>) req.getDetails();
            String dateDebutStr = (String) details.get("dateDebut");
            String dateFinStr = (String) details.get("dateFin");

            if (dateDebutStr == null || dateFinStr == null) return;

            LocalDate dateDebut = LocalDate.parse(dateDebutStr);
            LocalDate dateFin = LocalDate.parse(dateFinStr);

            // Find all ACTIVE appointments in the leave period and cancel them
            List<RendezVous> rdvs = rendezVousRepository.findByMedecinId(req.getMedecinId());
            for (RendezVous rdv : rdvs) {
                if (rdv.getDate() == null) continue;
                boolean inRange = !rdv.getDate().isBefore(dateDebut) && !rdv.getDate().isAfter(dateFin);
                boolean isActive = "EN_ATTENTE".equals(rdv.getStatut()) || "CONFIRME".equals(rdv.getStatut());
                if (inRange && isActive) {
                    rdv.setStatut("ANNULE");
                    rendezVousRepository.save(rdv);

                    // Notify the patient
                    Notification notifPatient = new Notification();
                    notifPatient.setUserId(rdv.getPatientId());
                    notifPatient.setTitre("❌ Rendez-vous annulé — Congé médecin");
                    notifPatient.setMessage("Votre rendez-vous avec Dr. " + req.getMedecinNom()
                            + " le " + rdv.getDate() + " à " + rdv.getHeure()
                            + " a été annulé suite à un congé approuvé. Veuillez reprendre un rendez-vous à une date ultérieure.");
                    notifPatient.setType("RDV_ANNULE");
                    notifPatient.setLu(false);
                    notificationRepository.save(notifPatient);
                }
            }
        } catch (Exception e) {
            System.err.println("Error handling leave approval: " + e.getMessage());
        }
    }


    @SuppressWarnings("unchecked")
    private void handleSlotDurationApproval(DoctorRequest req) {
        try {
            Map<String, Object> details = (Map<String, Object>) req.getDetails();
            Object dureeObj = details.get("nouvelleDuree");
            if (dureeObj == null) return;

            int nouvelleDuree = Integer.parseInt(dureeObj.toString());
            Optional<User> optMedecin = userRepository.findById(req.getMedecinId());
            if (optMedecin.isPresent()) {
                User medecin = optMedecin.get();
                medecin.setDureeCreneauPersonnalise(nouvelleDuree);
                userRepository.save(medecin);
            }
        } catch (Exception e) {
            System.err.println("Error handling slot duration approval: " + e.getMessage());
        }
    }

    private String formatType(String type) {
        return switch (type) {
            case "CONGE" -> "Demande de Congé";
            case "DEROGATION_HORAIRE" -> "Exception de Jour";
            case "DUREE_CRENEAU" -> "Durée de Créneau Personnalisée";
            default -> type;
        };
    }
}
