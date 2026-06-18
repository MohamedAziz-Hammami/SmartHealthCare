package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Disponibilite;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/disponibilites")
@CrossOrigin(origins = "http://localhost:4200")
public class DisponibiliteController {

    @Autowired
    private UserRepository userRepository;

    @GetMapping("/all")
    public List<Map<String, Object>> getAllFutureDisponibilites() {
        String today = LocalDate.now().toString();

        List<User> activeMedecins = userRepository.findByRole("MEDECIN")
                .stream()
                .filter(u -> "ACTIF".equals(u.getStatut()))
                .toList();

        List<Map<String, Object>> allDispos = new ArrayList<>();

        for (User medecin : activeMedecins) {
            if (medecin.getDisponibilites() != null) {
                for (Disponibilite d : medecin.getDisponibilites()) {
                    if (d.getDate() != null && d.getDate().compareTo(today) >= 0 && d.getCreneaux() != null && !d.getCreneaux().isEmpty()) {
                        Map<String, Object> row = new HashMap<>();
                        row.put("id", d.getId());
                        row.put("medecinId", medecin.getId());
                        row.put("medecinNom", medecin.getNom());
                        row.put("specialite", medecin.getSpecialite());
                        row.put("date", d.getDate());
                        row.put("heure", d.getCreneaux().get(0));
                        row.put("creneaux", d.getCreneaux());
                        allDispos.add(row);
                    }
                }
            }
        }
        allDispos.sort((a, b) -> ((String) a.get("date")).compareTo((String) b.get("date")));
        return allDispos;
    }

    @GetMapping("/medecin/{medecinId}")
    public List<Disponibilite> getByMedecin(@PathVariable String medecinId) {
        String today = LocalDate.now().toString();
        Optional<User> optUser = userRepository.findById(medecinId);
        if (optUser.isEmpty() || optUser.get().getDisponibilites() == null) {
            return List.of();
        }
        return optUser.get().getDisponibilites().stream()
                .filter(d -> d.getDate() != null && d.getDate().compareTo(today) >= 0)
                .toList();
    }

    @GetMapping("/medecin/{medecinId}/date/{date}")
    public List<String> getCreneauxForDate(
            @PathVariable String medecinId,
            @PathVariable String date) {
        Optional<User> optUser = userRepository.findById(medecinId);
        if (optUser.isEmpty() || optUser.get().getDisponibilites() == null) {
            return List.of();
        }
        return optUser.get().getDisponibilites().stream()
                .filter(d -> date.equals(d.getDate()))
                .map(Disponibilite::getCreneaux)
                .findFirst()
                .orElse(List.of());
    }

    @PostMapping
    public Disponibilite saveDisponibilite(@RequestBody Disponibilite dispo) {
        Optional<User> optUser = userRepository.findById(dispo.getMedecinId());
        if (optUser.isEmpty() || !"MEDECIN".equals(optUser.get().getRole())) return null;

        User user = optUser.get();
        if (user.getDisponibilites() == null) {
            user.setDisponibilites(new ArrayList<>());
        }
        
        if (dispo.getId() == null || dispo.getId().isEmpty()) {
            dispo.setId(UUID.randomUUID().toString());
        }

        Optional<Disponibilite> existing = user.getDisponibilites().stream()
                .filter(d -> d.getDate().equals(dispo.getDate()))
                .findFirst();

        if (existing.isPresent()) {
            existing.get().setCreneaux(dispo.getCreneaux());
        } else {
            user.getDisponibilites().add(dispo);
        }
        
        userRepository.save(user);
        return dispo;
    }

    @PutMapping("/medecin/{medecinId}/date/{date}/remove-creneau")
    public Disponibilite removeCreneau(
            @PathVariable String medecinId,
            @PathVariable String date,
            @RequestBody String creneau) {
        Optional<User> optUser = userRepository.findById(medecinId);
        if (optUser.isEmpty() || !"MEDECIN".equals(optUser.get().getRole()) || optUser.get().getDisponibilites() == null) return null;

        User user = optUser.get();
        Optional<Disponibilite> dispoOptional = user.getDisponibilites().stream()
                .filter(d -> date.equals(d.getDate()))
                .findFirst();

        if (dispoOptional.isPresent()) {
            Disponibilite d = dispoOptional.get();
            if (d.getCreneaux() != null) {
                d.getCreneaux().remove(creneau.trim().replace("\"", ""));
                userRepository.save(user);
            }
            return d;
        }
        return null;
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable String id) {
        List<User> medecins = userRepository.findByRole("MEDECIN");
        for (User u : medecins) {
            if (u.getDisponibilites() != null) {
                boolean removed = u.getDisponibilites().removeIf(d -> id.equals(d.getId()));
                if (removed) {
                    userRepository.save(u);
                    break;
                }
            }
        }
    }
}
