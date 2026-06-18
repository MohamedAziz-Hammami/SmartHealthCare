package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.model.Disponibilite;
import com.smarthealthcare1.backend.model.RendezVous;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.repository.RendezVousRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.smarthealthcare1.backend.model.SystemConfig;
import com.smarthealthcare1.backend.repository.SystemConfigRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/rendezvous")
@CrossOrigin(origins = "http://localhost:4200")
public class RendezVousController {

    @Autowired
    private RendezVousRepository rendezVousRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SystemConfigRepository systemConfigRepository;

    @GetMapping("/patient/{patientId}")
    public List<RendezVous> getByPatient(@PathVariable String patientId) {
        return rendezVousRepository.findByPatientId(patientId);
    }

    @GetMapping("/medecin/{medecinId}")
    public List<RendezVous> getByMedecin(@PathVariable String medecinId) {
        List<RendezVous> rdvs = rendezVousRepository.findByMedecinId(medecinId);
        // Universal Resolution: Map all patient names in memory for absolute correctness
        List<User> patients = userRepository.findByRole("PATIENT");
        java.util.Map<String, String> nameMap = new java.util.HashMap<>();
        for (User p : patients) {
            nameMap.put(p.getId(), p.getNom());
        }

        for (RendezVous rdv : rdvs) {
            String pid = rdv.getPatientId();
            if (pid != null && nameMap.containsKey(pid)) {
                rdv.setPatientNom(nameMap.get(pid));
            }
        }
        return rdvs;
    }

    @GetMapping("/medecin/{medecinId}/en-attente")
    public List<RendezVous> getPendingByMedecin(@PathVariable String medecinId) {
        return rendezVousRepository.findByMedecinId(medecinId)
                .stream().filter(r -> "EN_ATTENTE".equals(r.getStatut())).toList();
    }

    @GetMapping("/medecin/{medecinId}/with-ai-consent")
    public ResponseEntity<List<RendezVous>> getRdvsWithAiConsent(@PathVariable String medecinId) {
        return ResponseEntity.ok(rendezVousRepository.findByMedecinIdAndShareAiDiagnosisTrue(medecinId));
    }

    @PostMapping
    public ResponseEntity<?> createRendezVous(@RequestBody RendezVous rdv) {
        // --- 1. Load config ---
        SystemConfig config = systemConfigRepository.findById("global").orElse(null);
        if (config == null) {
            config = new SystemConfig(); // fallback defaults
            config.setDelaiAvantPriseRdv(2);
            config.setMaxRdvActifsPatient(2);
        }

        // --- 2. Check Anti-Spam (Max Active RDVs) ---
        int maxActifs = config.getMaxRdvActifsPatient() > 0 ? config.getMaxRdvActifsPatient() : 2;
        List<RendezVous> existingRdvs = rendezVousRepository.findByPatientId(rdv.getPatientId());
        
        LocalDate today = LocalDate.now();
        long activeCount = existingRdvs.stream()
                .filter(r -> "EN_ATTENTE".equals(r.getStatut()) || "CONFIRME".equals(r.getStatut()))
                .filter(r -> {
                    try {
                        return r.getDate() != null && !r.getDate().isBefore(today);
                    } catch (Exception e) { return false; }
                })
                .count();

        if (activeCount >= maxActifs) {
            return ResponseEntity.badRequest().body("Vous avez déjà atteint la limite autorisée de " + maxActifs + " rendez-vous actif(s). Vous devez terminer ou annuler vos anciens rendez-vous pour en prendre un nouveau.");
        }

        // --- Check if Patient is Banned ---
        Optional<User> optPatient = userRepository.findById(rdv.getPatientId());
        if (optPatient.isPresent()) {
            User patient = optPatient.get();
            if ("BLOQUE".equals(patient.getStatut()) || (patient.getDateFinBlocage() != null && patient.getDateFinBlocage().isAfter(LocalDateTime.now()))) {
                String unlockDate = patient.getDateFinBlocage() != null ? patient.getDateFinBlocage().toLocalDate().toString() : "une date ultérieure";
                return ResponseEntity.badRequest().body("Votre compte est actuellement suspendu de la prise de rendez-vous jusqu'au " + unlockDate + " suite à des absences répétées.");
            }
        }

        // --- 3. Check Lead Time (Delai avant prise de RDV) ---
        int leadTimeHours = config.getDelaiAvantPriseRdv();
        if (leadTimeHours > 0) {
            try {
                LocalDate rdvDate = rdv.getDate();
                LocalTime rdvTime = LocalTime.parse(rdv.getHeure());
                if (rdvDate != null && rdvTime != null) {
                    LocalDateTime rdvDateTime = LocalDateTime.of(rdvDate, rdvTime);
                    LocalDateTime now = LocalDateTime.now();

                    long hoursBetween = ChronoUnit.HOURS.between(now, rdvDateTime);
                    if (hoursBetween < leadTimeHours) {
                        return ResponseEntity.badRequest().body("Vous devez réserver au moins " + leadTimeHours + " heure(s) à l'avance.");
                    }
                }
            } catch (Exception e) {
                // Ignore parse errors, let it pass or fail elsewhere
            }
        }


        // --- End Validation ---

        String cleanMedecinNom = rdv.getMedecinNom() != null
                ? rdv.getMedecinNom().replaceAll("(?i)^Dr\\.\\s*", "").trim()
                : "";
        rdv.setMedecinNom(cleanMedecinNom);
        rdv.setStatut("EN_ATTENTE");

        RendezVous saved = rendezVousRepository.save(rdv);

        // --- 5. Automatically remove slot from doctor's availability ---
        Optional<User> optMedecinForDispo = userRepository.findById(rdv.getMedecinId());
        if (optMedecinForDispo.isPresent()) {
            User medecin = optMedecinForDispo.get();
            if (medecin.getDisponibilites() != null) {
                String targetDate = rdv.getDate().toString();
                String targetHeure = rdv.getHeure();
                
                medecin.getDisponibilites().stream()
                        .filter(d -> targetDate.equals(d.getDate()))
                        .findFirst()
                        .ifPresent(dispo -> {
                            if (dispo.getCreneaux() != null) {
                                dispo.getCreneaux().remove(targetHeure);
                                userRepository.save(medecin);
                            }
                        });
            }
        }

        Notification notifPatient = new Notification();
        notifPatient.setUserId(rdv.getPatientId());
        notifPatient.setTitre("📅 Demande de rendez-vous envoyée");
        notifPatient.setMessage("Votre demande de rendez-vous avec Dr. " + cleanMedecinNom +
                " (" + rdv.getSpecialite() + ") le " + rdv.getDate() + " à " + rdv.getHeure() +
                " est en attente de confirmation. Vous serez notifié dès validation.");
        notifPatient.setType("RDV_EN_ATTENTE");
        notificationRepository.save(notifPatient);

        Notification notifMedecin = new Notification();
        notifMedecin.setUserId(rdv.getMedecinId());
        notifMedecin.setTitre("📅 Nouvelle demande de rendez-vous");
        notifMedecin.setMessage("Le patient " + rdv.getPatientNom() +
                " a demandé un rendez-vous le " + rdv.getDate() + " à " + rdv.getHeure() +
                ". Veuillez confirmer ou refuser depuis votre tableau de bord.");
        notifMedecin.setType("RDV_EN_ATTENTE");
        notificationRepository.save(notifMedecin);

        return ResponseEntity.ok(saved);
    }

    @PutMapping("/{id}/confirmer")
    public RendezVous confirmerRendezVous(@PathVariable String id) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("CONFIRME");
        RendezVous saved = rendezVousRepository.save(rdv);

        Notification notif = new Notification();
        notif.setUserId(rdv.getPatientId());
        notif.setTitre("✅ Rendez-vous confirmé !");
        notif.setMessage("Votre rendez-vous avec Dr. " + rdv.getMedecinNom() +
                " (" + rdv.getSpecialite() + ") le " + rdv.getDate() + " à " + rdv.getHeure() +
                " a été confirmé. Veuillez vous présenter 10 minutes avant l'heure prévue.");
        notif.setType("RDV_CONFIRME");
        notificationRepository.save(notif);

        return saved;
    }

    @PutMapping("/{id}/absent")
    public RendezVous signalerAbsence(@PathVariable String id) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("ABSENT");
        RendezVous saved = rendezVousRepository.save(rdv);

        // Load config
        SystemConfig config = systemConfigRepository.findById("global").orElse(null);
        int maxAbsences = (config != null && config.getSanctionsAbsence() > 0) ? config.getSanctionsAbsence() : 3;
        int banMonths = (config != null && config.getDureeBlocageAbsence() > 0) ? config.getDureeBlocageAbsence() : 6;

        Optional<User> optPatient = userRepository.findById(rdv.getPatientId());
        if (optPatient.isPresent()) {
            User patient = optPatient.get();
            int currentAbsences = patient.getAbsencesNonJustifiees() + 1;
            patient.setAbsencesNonJustifiees(currentAbsences);
            int remaining = maxAbsences - currentAbsences;

            Notification notif = new Notification();
            notif.setUserId(patient.getId());

            if (currentAbsences >= maxAbsences) {
                // DO NOT set statut='BLOQUE' — that breaks login.
                // Use dateFinBlocage to block booking only.
                patient.setDateFinBlocage(LocalDateTime.now().plusMonths(banMonths));

                notif.setTitre("⛔ Compte suspendu — Limite d'absences atteinte");
                notif.setMessage("Vous n'avez pas honoré votre rendez-vous avec Dr. " + rdv.getMedecinNom()
                        + " le " + rdv.getDate() + " à " + rdv.getHeure()
                        + ". Suite à " + currentAbsences + " absences non justifiées (limite : " + maxAbsences
                        + "), la prise de rendez-vous en ligne sur votre compte est suspendue pour une durée de "
                        + banMonths + " mois.");
                notif.setType("COMPTE_BLOQUE");
            } else {
                notif.setTitre("⚠️ Avertissement d'absence (" + currentAbsences + "/" + maxAbsences + ")");
                notif.setMessage("Vous n'avez pas honoré votre rendez-vous avec Dr. " + rdv.getMedecinNom()
                        + " le " + rdv.getDate() + " à " + rdv.getHeure()
                        + ". Il s'agit de votre " + currentAbsences + "e absence non justifiée. "
                        + "Attention : après " + maxAbsences + " absences au total, votre compte sera suspendu "
                        + "de la prise de RDV en ligne pour " + banMonths + " mois."
                        + " Il vous reste " + remaining + " absence(s) avant la sanction.");
                notif.setType("AVERTISSEMENT_ABSENCE");
            }

            userRepository.save(patient);
            notificationRepository.save(notif);
        }

        return saved;
    }

    @PutMapping("/{id}/annuler")
    public RendezVous annulerRendezVous(@PathVariable String id, @RequestParam(required = false, defaultValue = "patient") String initiator) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("ANNULE");
        RendezVous saved = rendezVousRepository.save(rdv);

        if (rdv.getMedecinId() != null && rdv.getDate() != null && rdv.getHeure() != null) {
            String date = rdv.getDate().toString();

            Optional<User> optMedecin = userRepository.findById(rdv.getMedecinId());
            if (optMedecin.isPresent() && "MEDECIN".equals(optMedecin.get().getRole())) {
                User medecin = optMedecin.get();
                if (medecin.getDisponibilites() == null) {
                    medecin.setDisponibilites(new ArrayList<>());
                }

                Optional<Disponibilite> optDispo = medecin.getDisponibilites().stream()
                        .filter(d -> date.equals(d.getDate()))
                        .findFirst();

                Disponibilite disponibilite;
                if (optDispo.isPresent()) {
                    disponibilite = optDispo.get();
                } else {
                    disponibilite = new Disponibilite();
                    disponibilite.setId(UUID.randomUUID().toString());
                    disponibilite.setMedecinId(rdv.getMedecinId());
                    disponibilite.setDate(date);
                    disponibilite.setCreneaux(new ArrayList<>());
                    medecin.getDisponibilites().add(disponibilite);
                }

                List<String> creneaux = disponibilite.getCreneaux();
                if (creneaux == null) {
                    creneaux = new ArrayList<>();
                    disponibilite.setCreneaux(creneaux);
                }
                
                if (!creneaux.contains(rdv.getHeure())) {
                    creneaux.add(rdv.getHeure());
                    creneaux.sort(String::compareTo);
                }
                
                userRepository.save(medecin);
            }
        }

        Notification notifPatient = new Notification();
        notifPatient.setUserId(rdv.getPatientId());
        notifPatient.setTitre("❌ Rendez-vous annulé");
        notifPatient.setMessage("Votre rendez-vous avec Dr. " + rdv.getMedecinNom() +
                " le " + rdv.getDate() + " à " + rdv.getHeure() +
                " a été annulé. Vous pouvez reprendre un nouveau rendez-vous à tout moment.");
        notifPatient.setType("RDV_ANNULE");
        notificationRepository.save(notifPatient);

        if (!"medecin".equals(initiator)) {
            Notification notifMedecin = new Notification();
            notifMedecin.setUserId(rdv.getMedecinId());
            notifMedecin.setTitre("❌ Annulation de rendez-vous");
            notifMedecin.setMessage("Le patient " + rdv.getPatientNom() +
                    " a annulé le rendez-vous du " + rdv.getDate() + " à " + rdv.getHeure() + ".");
            notifMedecin.setType("RDV_ANNULE");
            notificationRepository.save(notifMedecin);
        }

        return saved;
    }

    @PutMapping("/{id}/proposer-report")
    public RendezVous proposerReport(@PathVariable String id, @RequestBody java.util.Map<String, String> body) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("REPORT_PROPOSE");
        
        if (body.containsKey("newDate")) {
            if (rdv.getOldDate() == null) rdv.setOldDate(rdv.getDate());
            rdv.setDate(LocalDate.parse(body.get("newDate")));
        }
        if (body.containsKey("newTime")) {
            if (rdv.getOldHeure() == null) rdv.setOldHeure(rdv.getHeure());
            rdv.setHeure(body.get("newTime"));
        }
        if (body.containsKey("notePatient")) {
            rdv.setNoteMedecin(body.get("notePatient"));
        }
        
        RendezVous saved = rendezVousRepository.save(rdv);

        Notification notif = new Notification();
        notif.setUserId(rdv.getPatientId());
        notif.setTitre("📅 Proposition de report");
        notif.setMessage("Le médecin propose de reporter votre rendez-vous au " + rdv.getDate() + " à " + rdv.getHeure() + ". " + body.getOrDefault("notePatient", ""));
        notif.setType("RDV_REPORT_PROPOSE");
        notificationRepository.save(notif);

        return saved;
    }

    @PutMapping("/{id}/accepter-report")
    public RendezVous accepterReport(@PathVariable String id) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("CONFIRME");
        RendezVous saved = rendezVousRepository.save(rdv);

        Notification notifMedecin = new Notification();
        notifMedecin.setUserId(rdv.getMedecinId());
        notifMedecin.setTitre("✅ Proposition acceptée");
        notifMedecin.setMessage("Le patient " + rdv.getPatientNom() + " a accepté votre proposition de report. Le rendez-vous est maintenant confirmé pour le " + rdv.getDate() + " à " + rdv.getHeure() + ".");
        notifMedecin.setType("RDV_CONFIRME");
        notificationRepository.save(notifMedecin);

        return saved;
    }

    @PutMapping("/{id}/refuser-report")
    public RendezVous refuserReport(@PathVariable String id) {
        RendezVous rdv = rendezVousRepository.findById(id).orElseThrow();
        rdv.setStatut("ANNULE");
        RendezVous saved = rendezVousRepository.save(rdv);

        // Also add the availability back if we are cancelling!
        if (rdv.getMedecinId() != null && rdv.getDate() != null && rdv.getHeure() != null) {
            String date = rdv.getDate().toString();
            com.smarthealthcare1.backend.model.User user = userRepository.findById(rdv.getMedecinId()).orElse(null);
            if (user != null && user.getDisponibilites() != null) {
                user.getDisponibilites().stream()
                        .filter(d -> date.equals(d.getDate()))
                        .findFirst()
                        .ifPresent(dispo -> {
                            if (dispo.getCreneaux() == null) dispo.setCreneaux(new java.util.ArrayList<>());
                            if (!dispo.getCreneaux().contains(rdv.getHeure())) {
                                dispo.getCreneaux().add(rdv.getHeure());
                                dispo.getCreneaux().sort(String::compareTo);
                                userRepository.save(user);
                            }
                        });
            }
        }

        Notification notifMedecin = new Notification();
        notifMedecin.setUserId(rdv.getMedecinId());
        notifMedecin.setTitre("❌ Proposition refusée");
        notifMedecin.setMessage("Le patient " + rdv.getPatientNom() + " a refusé la nouvelle date proposée. Le rendez-vous est annulé.");
        notifMedecin.setType("RDV_ANNULE");
        notificationRepository.save(notifMedecin);

        return saved;
    }
}
