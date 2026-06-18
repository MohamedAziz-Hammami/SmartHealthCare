package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.model.RendezVous;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.model.Specialty;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.repository.RendezVousRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import com.smarthealthcare1.backend.repository.SpecialtyRepository;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin")
@CrossOrigin(origins = "http://localhost:4200")
public class AdminController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private RendezVousRepository rendezVousRepository;

    @Autowired
    private SpecialtyRepository specialtyRepository;


    // =========================
    // ===== PENDING DOCTORS ===
    // =========================
    @GetMapping("/medecins/en-attente")
    public List<User> getMedecinsEnAttente() {
        return userRepository.findAll().stream().filter(u -> "MEDECIN".equalsIgnoreCase(u.getRole()))
                .filter(u -> "EN_ATTENTE".equals(u.getStatut()))
                .toList();
    }


    // =========================
    // ===== VALIDATE DOCTOR ===
    // =========================
    @PutMapping("/medecins/{id}/valider")
    public User validerMedecin(@PathVariable String id) {

        User user = userRepository.findById(id)
                  .orElseThrow(() -> new RuntimeException("Médecin introuvable"));

          user.setStatut("ACTIF");
          if (user.getDateInscription() == null || user.getDateInscription().isEmpty()) {
              user.setDateInscription(java.time.LocalDate.now().toString());
          }
        userRepository.save(user);

        Notification notif = new Notification();
        notif.setUserId(id);
        notif.setTitre("âœ… Compte ApprouvÃ©");
        notif.setMessage("FÃ©licitations Dr. " + user.getNom() +
                " ! Votre compte mÃ©decin a Ã©tÃ© approuvÃ©. Vous pouvez maintenant vous connecter.");
        notif.setType("COMPTE_VALIDE");
        notif.setLu(false);
        // âŒ DO NOT set dateEnvoi here
        // It's already auto-set in Notification constructor

        notificationRepository.save(notif);

        return user;
    }


    // =========================
    // ===== REJECT DOCTOR =====
    // =========================
    @PutMapping("/medecins/{id}/rejeter")
    public User rejeterMedecin(@PathVariable String id) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("MÃ©decin introuvable"));

        user.setStatut("INACTIF");
        userRepository.save(user);

        Notification notif = new Notification();
        notif.setUserId(id);
        notif.setTitre("âŒ Demande RefusÃ©e");
        notif.setMessage(
                "Votre demande d'inscription en tant que mÃ©decin a Ã©tÃ© refusÃ©e. " +
                        "Veuillez contacter l'administration pour plus d'informations.");
        notif.setType("COMPTE_REJETE");
        notif.setLu(false);
        // âŒ dateEnvoi auto-set

        notificationRepository.save(notif);

        return user;
    }


    // =========================
    // ===== ALL USERS =========
    // =========================
    @GetMapping("/users")
    public List<User> getAllUsers() {
        // RGPD: Ne jamais retourner les patients
        return userRepository.findAll().stream()
                .filter(u -> !"PATIENT".equals(u.getRole()))
                .collect(Collectors.toList());
    }

    @GetMapping("/medecins")
    public List<User> getMedecins() {
        List<User> list = userRepository.findAll().stream()
                .filter(u -> "MEDECIN".equalsIgnoreCase(u.getRole()))
                .collect(Collectors.toList());
        for (User u : list) {
            if ("ACTIF".equals(u.getStatut()) && (u.getDateInscription() == null || u.getDateInscription().trim().isEmpty() || "2024-02-15".equals(u.getDateInscription()))) {
                try {
                    // Extracting the correct UNIX timestamp from the MongoDB ObjectId string for creation date
                    long timestamp = Long.parseLong(u.getId().substring(0, 8), 16);
                    java.time.LocalDate actualDate = java.time.Instant.ofEpochSecond(timestamp).atZone(java.time.ZoneId.systemDefault()).toLocalDate();
                    u.setDateInscription(actualDate.toString());
                } catch (Exception ex) {
                    u.setDateInscription(java.time.LocalDate.now().toString());
                }
                userRepository.save(u);
            }
        }
        return list;
    }


    // =========================
    // ===== DELETE USER =======
    // =========================
    @DeleteMapping("/users/{id}")
    public void deleteUser(@PathVariable String id) {
        userRepository.deleteById(id);
    }


    // =========================
    // ===== TOGGLE STATUT =====
    // =========================
    @PutMapping("/users/{id}/toggle-statut")
    public User toggleStatut(@PathVariable String id) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Utilisateur introuvable"));

        if ("ACTIF".equals(user.getStatut())) {
            user.setStatut("INACTIF");
        } else {
            user.setStatut("ACTIF");
        }

        return userRepository.save(user);
    }


    // =========================
    // ===== EDIT USER =========
    // =========================
    @PutMapping("/users/{id}/edit")
    public User editUser(@PathVariable String id,
                         @RequestBody Map<String, Object> updates) {

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Utilisateur introuvable"));

        if (updates.containsKey("nom"))
            user.setNom((String) updates.get("nom"));

        if (updates.containsKey("email"))
            user.setEmail((String) updates.get("email"));

        if (updates.containsKey("telephone"))
            user.setTelephone((String) updates.get("telephone"));

        if (updates.containsKey("specialite"))
            user.setSpecialite((String) updates.get("specialite"));

        if (updates.containsKey("adresseCabinet"))
            user.setAdresseCabinet((String) updates.get("adresseCabinet"));

        return userRepository.save(user);
    }


    // =========================
    // ===== MAIN STATS ========
    // =========================
    @GetMapping("/medecins/{id}/stats")
    public Map<String, Object> getMedecinStats(@PathVariable String id) {
        List<RendezVous> allRdv = rendezVousRepository.findAll();
        List<RendezVous> docRdv = allRdv.stream()
                .filter(r -> id.equals(r.getMedecinId()))
                .collect(Collectors.toList());
        
        String ym = LocalDate.now().toString().substring(0, 7); // yyyy-MM
        long rdvThisMonth = docRdv.stream()
                .filter(r -> r.getDate() != null && r.getDate().toString().startsWith(ym))
                .count();
        
        long patients = docRdv.stream()
                .map(RendezVous::getPatientId)
                .filter(Objects::nonNull)
                .distinct()
                .count();
        
        long confirmed = docRdv.stream().filter(r -> "CONFIRME".equals(r.getStatut())).count();
        long pending = docRdv.stream().filter(r -> "EN_ATTENTE".equals(r.getStatut())).count();
        long cancelled = docRdv.stream().filter(r -> "ANNULE".equals(r.getStatut())).count();

        Map<String, Object> res = new HashMap<>();
        res.put("totalRdv", docRdv.size());
        res.put("rdvThisMonth", rdvThisMonth);
        res.put("totalPatients", patients);
        res.put("confirmed", confirmed);
        res.put("pending", pending);
        res.put("cancelled", cancelled);
        return res;
    }

    @GetMapping("/stats")
    public Map<String, Long> getStats() {

        List<User> allUsers = userRepository.findAll();
        List<RendezVous> allRdv = rendezVousRepository.findAll();
        String today = LocalDate.now().toString();

        Map<String, Long> stats = new HashMap<>();

        stats.put("totalUsers", (long) allUsers.size());

        stats.put("totalPatients",
                allUsers.stream()
                        .filter(u -> "PATIENT".equals(u.getRole()))
                        .count());

        stats.put("totalMedecins",
                allUsers.stream()
                        .filter(u -> "MEDECIN".equals(u.getRole())
                                && "ACTIF".equals(u.getStatut()))
                        .count());

        stats.put("pendingMedecins",
                allUsers.stream()
                        .filter(u -> "MEDECIN".equals(u.getRole())
                                && "EN_ATTENTE".equals(u.getStatut()))
                        .count());

        stats.put("totalRdv", (long) allRdv.size());

        String currentYearMonth = LocalDate.now().toString().substring(0, 7);
        stats.put("rdvThisMonth",
                allRdv.stream()
                        .filter(r -> r.getDate() != null && r.getDate().toString().startsWith(currentYearMonth))
                        .count());

        stats.put("rdvToday",
                allRdv.stream()
                        .filter(r -> today.equals(r.getDate()))
                        .count());

        stats.put("rdvConfirmes",
                allRdv.stream()
                        .filter(r -> "CONFIRME".equals(r.getStatut()))
                        .count());

        stats.put("rdvEnAttente",
                allRdv.stream()
                        .filter(r -> "EN_ATTENTE".equals(r.getStatut()))
                        .count());

        return stats;
    }


    // ===============================
    // ===== RDV BY SPECIALITE =======
    // ===============================
    @GetMapping("/stats/by-month")
    public List<Map<String, Object>> getRdvByMonth() {
        List<RendezVous> allRdv = rendezVousRepository.findAll();
        String year = LocalDate.now().toString().substring(0, 4); // "2026"
        
        Map<String, Long> countByMonth = allRdv.stream()
                .filter(r -> r.getDate() != null && r.getDate().toString().startsWith(year))
                .collect(Collectors.groupingBy(
                        r -> r.getDate().toString().substring(5, 7), // "01", "02"
                        Collectors.counting()
                ));
        
        List<Map<String, Object>> result = new ArrayList<>();
        String[] months = {"01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"};
        for (String m : months) {
            Map<String, Object> map = new HashMap<>();
            map.put("month", m);
            map.put("count", countByMonth.getOrDefault(m, 0L));
            result.add(map);
        }
        return result;
    }

    @GetMapping("/stats/by-specialite")
    public List<Map<String, Object>> getRdvBySpecialite() {

        List<RendezVous> allRdv = rendezVousRepository.findAll();

        Map<String, Long> grouped = allRdv.stream()
                .filter(r -> r.getSpecialite() != null && !r.getSpecialite().isEmpty())
                .collect(Collectors.groupingBy(
                        RendezVous::getSpecialite,
                        Collectors.counting()
                ));

        long total = grouped.values().stream()
                .mapToLong(Long::longValue)
                .sum();

        return grouped.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .filter(e -> e.getValue() >= 1)
                .map(e -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("specialite", e.getKey());
                    m.put("count", e.getValue());
                    m.put("percentage",
                            total > 0 ? (e.getValue() * 100 / total) : 0);
                    return m;
                })
                .toList();
    }


    // ===============================
    // ===== TOP MEDECINS ============
    // ===============================
    @GetMapping("/stats/top-medecins")
    public List<Map<String, Object>> getTopMedecins() {

        List<RendezVous> allRdv = rendezVousRepository.findAll();

        Map<String, Set<String>> medecinPatients = new HashMap<>();

        for (RendezVous rdv : allRdv) {
            if (rdv.getMedecinId() != null) {
                medecinPatients
                        .computeIfAbsent(rdv.getMedecinId(),
                                k -> new HashSet<>())
                        .add(rdv.getPatientId());
            }
        }

        Map<String, Long> medecinRdvCount =
                allRdv.stream()
                        .filter(r -> r.getMedecinId() != null)
                        .collect(Collectors.groupingBy(
                                RendezVous::getMedecinId,
                                Collectors.counting()
                        ));

        return medecinPatients.entrySet().stream()
                .sorted((a, b) ->
                        b.getValue().size() - a.getValue().size())
                .limit(5)
                .map(e -> {

                    Map<String, Object> m = new HashMap<>();

                    userRepository.findById(e.getKey())
                            .ifPresent(u -> {
                                m.put("nom", u.getNom());
                                m.put("specialite", u.getSpecialite());
                            });

                    m.put("medecinId", e.getKey());
                    m.put("totalPatients", e.getValue().size());
                    m.put("totalRdv",
                            medecinRdvCount.getOrDefault(
                                    e.getKey(), 0L));

                    return m;
                })
                .filter(m -> m.containsKey("nom"))
                .toList();
    }


    // ===============================
    // ===== RECENT ACTIVITY =========
    // ===============================
    @GetMapping("/stats/recent-activity")
    public List<Map<String, Object>> getRecentActivity() {

        List<User> allUsers = userRepository.findAll();

        List<Map<String, Object>> activity = new ArrayList<>();

        int size = allUsers.size();
        int start = Math.max(0, size - 6);

        for (int i = size - 1; i >= start; i--) {
            User u = allUsers.get(i);

            Map<String, Object> item = new HashMap<>();
            item.put("nom", u.getNom());
            item.put("role", u.getRole());
            item.put("statut", u.getStatut());
            item.put("email", u.getEmail());

            activity.add(item);
        }

        return activity;
    }


    // ===============================
    // ===== ALL RDV ================
    // ===============================
    @GetMapping("/rdv")
    public List<RendezVous> getAllRdv() {
        return rendezVousRepository.findAll();
    }

    // ===============================
    // ===== SPECIALTY MANAGEMENT ===
    // ===============================

    @GetMapping("/specialties")
    public List<Specialty> getAllSpecialties() {
        return specialtyRepository.findAll();
    }

    @PostMapping("/specialties")
    public Specialty createSpecialty(@RequestBody Specialty specialty) {
        return specialtyRepository.save(specialty);
    }

    @DeleteMapping("/specialties/{id}")
    public void deleteSpecialty(@PathVariable String id) {
        specialtyRepository.deleteById(id);
    }

    @GetMapping("/specialties/{id}/doctors")
    public List<Map<String, String>> getDoctorsBySpecialty(@PathVariable String id) {
        Specialty specialty = specialtyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("SpÃ©cialitÃ© introuvable"));
        return userRepository.findAll().stream().filter(u -> "MEDECIN".equalsIgnoreCase(u.getRole()) && specialty.getName().equalsIgnoreCase(u.getSpecialite())).toList()
                .stream()
                .map(u -> {
                    Map<String, String> m = new HashMap<>();
                    m.put("id", u.getId());
                    m.put("nom", u.getNom());
                    m.put("email", u.getEmail());
                    m.put("statut", u.getStatut());
                    return m;
                })
                .toList();
    }

    @DeleteMapping("/specialties/{id}/cascade")
    public Map<String, Object> deleteSpecialtyWithDoctors(@PathVariable String id) {
        Specialty specialty = specialtyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("SpÃ©cialitÃ© introuvable"));
        List<User> doctors = userRepository.findAll().stream().filter(u -> "MEDECIN".equalsIgnoreCase(u.getRole()) && specialty.getName().equalsIgnoreCase(u.getSpecialite())).toList();
        for (User doc : doctors) {
            userRepository.deleteById(doc.getId());
        }
        specialtyRepository.deleteById(id);
        Map<String, Object> result = new HashMap<>();
        result.put("deletedDoctors", doctors.size());
        result.put("specialty", specialty.getName());
        return result;
    }

    @PatchMapping("/specialties/{id}")
    public Map<String, Object> renameSpecialty(@PathVariable String id,
                                               @RequestBody Map<String, String> body) {
        String newName = body.get("name");
        if (newName == null || newName.isBlank()) {
            throw new RuntimeException("Le nom est requis");
        }
        Specialty specialty = specialtyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("SpÃ©cialitÃ© introuvable"));
        String oldName = specialty.getName();
        specialty.setName(newName.trim());
        specialtyRepository.save(specialty);

        // Update all doctors linked to old specialty name
        List<User> doctors = userRepository.findAll().stream().filter(u -> "MEDECIN".equalsIgnoreCase(u.getRole()) && oldName.equalsIgnoreCase(u.getSpecialite())).toList();
        for (User doc : doctors) {
            doc.setSpecialite(newName.trim());
            userRepository.save(doc);
        }

        // Update all RDV linked to old specialty name
        List<RendezVous> rdvs = rendezVousRepository.findAll().stream()
                .filter(r -> oldName.equals(r.getSpecialite()))
                .collect(Collectors.toList());
        for (RendezVous rdv : rdvs) {
            rdv.setSpecialite(newName.trim());
            rendezVousRepository.save(rdv);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("id", id);
        result.put("oldName", oldName);
        result.put("newName", newName.trim());
        result.put("updatedDoctors", doctors.size());
        result.put("updatedRdv", rdvs.size());
        return result;
    }
}






