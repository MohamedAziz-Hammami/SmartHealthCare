package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.DoctorRating;
import com.smarthealthcare1.backend.model.RendezVous;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.RendezVousRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/ratings")
@CrossOrigin(origins = "http://localhost:4200")
public class RatingController {

    @Autowired private UserRepository userRepository;
    @Autowired private RendezVousRepository rdvRepository;

    // GET all ratings for a doctor (embedded in User)
    @GetMapping("/medecin/{medecinId}")
    public ResponseEntity<?> getRatings(@PathVariable String medecinId) {
        return userRepository.findById(medecinId)
            .map(doc -> ResponseEntity.ok(doc.getRatings() != null ? doc.getRatings() : new ArrayList<>()))
            .orElse(ResponseEntity.notFound().build());
    }

    // GET summary: average + count
    @GetMapping("/medecin/{medecinId}/summary")
    public Map<String, Object> getSummary(@PathVariable String medecinId) {
        Map<String, Object> result = new HashMap<>();
        User doc = userRepository.findById(medecinId).orElse(null);
        if (doc == null || doc.getRatings() == null || doc.getRatings().isEmpty()) {
            result.put("ratingMoyen", 0.0);
            result.put("nombreAvis", 0);
            return result;
        }
        double avg = doc.getRatings().stream()
            .mapToInt(DoctorRating::getStars).average().orElse(0.0);
        result.put("ratingMoyen", Math.round(avg * 10.0) / 10.0);
        result.put("nombreAvis", doc.getRatings().size());
        return result;
    }

    // GET patient's own rating for a doctor
    @GetMapping("/patient/{patientId}/medecin/{medecinId}")
    public ResponseEntity<?> getMyRating(
            @PathVariable String patientId,
            @PathVariable String medecinId) {
        User doc = userRepository.findById(medecinId).orElse(null);
        if (doc == null || doc.getRatings() == null) return ResponseEntity.noContent().build();
        return doc.getRatings().stream()
            .filter(r -> patientId.equals(r.getPatientId()))
            .findFirst()
            .map(ResponseEntity::ok)
            .orElse(ResponseEntity.noContent().build());
    }

    // GET eligibility check
    @GetMapping("/eligible/{patientId}/medecin/{medecinId}")
    public Map<String, Boolean> checkEligibility(
            @PathVariable String patientId,
            @PathVariable String medecinId) {
        List<RendezVous> rdvs = rdvRepository.findByPatientIdAndMedecinId(patientId, medecinId);
        boolean eligible = rdvs.stream().anyMatch(r ->
            "CONFIRME".equals(r.getStatut()) &&
            r.getDate() != null &&
            !r.getDate().isAfter(LocalDate.now())
        );
        return Collections.singletonMap("eligible", eligible);
    }

    // GET pending ratings for rating pill
    @GetMapping("/pending/{patientId}")
    public List<Map<String, Object>> getPendingRatings(@PathVariable String patientId) {
        List<RendezVous> confirmed = rdvRepository.findByPatientIdAndStatut(patientId, "CONFIRME");
        LocalDate today = LocalDate.now();

        // Get all doctors this patient has already rated
        Set<String> alreadyRated = new HashSet<>();
        List<RendezVous> allPatientRdvs = rdvRepository.findByPatientId(patientId);
        Set<String> doctorIds = allPatientRdvs.stream()
            .map(RendezVous::getMedecinId).collect(Collectors.toSet());

        for (String docId : doctorIds) {
            userRepository.findById(docId).ifPresent(doc -> {
                if (doc.getRatings() != null &&
                    doc.getRatings().stream().anyMatch(r -> patientId.equals(r.getPatientId()))) {
                    alreadyRated.add(docId);
                }
            });
        }

        return confirmed.stream()
            .filter(r -> r.getDate() != null && !r.getDate().isAfter(today))
            .filter(r -> !alreadyRated.contains(r.getMedecinId()))
            .sorted(Comparator.comparing(RendezVous::getDate).reversed())
            .limit(1)
            .map(r -> {
                Map<String, Object> map = new HashMap<>();
                map.put("rdvId", r.getId());
                map.put("medecinId", r.getMedecinId());
                map.put("medecinNom", r.getMedecinNom());
                map.put("specialite", r.getSpecialite());
                map.put("date", r.getDate().toString());
                map.put("heure", r.getHeure());
                return map;
            })
            .collect(Collectors.toList());
    }

    // GET all doctor IDs that this patient has already rated
    @GetMapping("/rated-doctors/{patientId}")
    public List<String> getRatedDoctors(@PathVariable String patientId) {
        Set<String> alreadyRated = new HashSet<>();
        List<RendezVous> allPatientRdvs = rdvRepository.findByPatientId(patientId);
        Set<String> doctorIds = allPatientRdvs.stream()
            .map(RendezVous::getMedecinId).collect(Collectors.toSet());

        for (String docId : doctorIds) {
            userRepository.findById(docId).ifPresent(doc -> {
                if (doc.getRatings() != null &&
                    doc.getRatings().stream().anyMatch(r -> patientId.equals(r.getPatientId()))) {
                    alreadyRated.add(docId);
                }
            });
        }
        return new ArrayList<>(alreadyRated);
    }

    // POST create or update rating (one per patient per doctor)
    @PostMapping
    public ResponseEntity<?> submitRating(@RequestBody Map<String, Object> body) {
        String medecinId  = (String) body.get("medecinId");
        String patientId  = (String) body.get("patientId");
        String patientNom = (String) body.get("patientNom");
        
        // Safer way to get stars as Integer
        Object starsObj = body.get("stars");
        Integer stars = null;
        if (starsObj instanceof Number) {
            stars = ((Number) starsObj).intValue();
        }

        String comment    = (String) body.get("comment");
        Boolean anonymous = body.get("anonymous") != null && (Boolean) body.get("anonymous");

        if (medecinId == null || patientId == null || stars == null)
            return ResponseEntity.badRequest().body("Missing required fields");

        // Validate eligibility (TEMPORARILY DISABLED FOR DEBUGGING)
        /*
        List<RendezVous> rdvs = rdvRepository.findByPatientIdAndMedecinId(patientId, medecinId);
        boolean eligible = rdvs.stream().anyMatch(r ->
            "CONFIRME".equals(r.getStatut()) || "TERMINE".equals(r.getStatut()) || "ABSENT".equals(r.getStatut())
        );
        
        if (!eligible) {
            System.out.println("Eligibility failed for patient " + patientId + " and medecin " + medecinId);
            return ResponseEntity.badRequest().body("Patient non éligible : " + patientId + " / " + medecinId);
        }
        */

        User doc = userRepository.findById(medecinId).orElse(null);
        if (doc == null) return ResponseEntity.notFound().build();

        if (doc.getRatings() == null) doc.setRatings(new ArrayList<>());

        // Check if patient already rated — update existing
        Optional<DoctorRating> existing = doc.getRatings().stream()
            .filter(r -> patientId.equals(r.getPatientId()))
            .findFirst();

        if (existing.isPresent()) {
            DoctorRating r = existing.get();
            r.setStars(stars);
            r.setComment(comment);
            r.setAnonymous(anonymous);
            r.setUpdatedAt(LocalDateTime.now());
        } else {
            DoctorRating newRating = new DoctorRating();
            newRating.setId(UUID.randomUUID().toString());
            newRating.setPatientId(patientId);
            newRating.setPatientNom(patientNom);
            newRating.setStars(stars);
            newRating.setComment(comment);
            newRating.setAnonymous(anonymous);
            newRating.setCreatedAt(LocalDateTime.now());
            newRating.setUpdatedAt(LocalDateTime.now());
            doc.getRatings().add(newRating);
        }

        // Recalculate average
        double avg = doc.getRatings().stream()
            .mapToInt(DoctorRating::getStars).average().orElse(0.0);
        doc.setRatingMoyen(Math.round(avg * 10.0) / 10.0);
        doc.setNombreAvis(doc.getRatings().size());

        userRepository.save(doc);
        return ResponseEntity.ok(Map.of("success", true));
    }
}
