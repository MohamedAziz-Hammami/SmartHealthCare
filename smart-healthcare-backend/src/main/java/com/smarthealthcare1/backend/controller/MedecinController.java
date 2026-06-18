package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/medecins")
@CrossOrigin(origins = "http://localhost:4200")
public class MedecinController {

    @Autowired
    private UserRepository userRepository;

    @GetMapping
    public List<User> getAllMedecins() {
        return userRepository.findByRole("MEDECIN");
    }

    @GetMapping("/{id}")
    public User getMedecinById(@PathVariable String id) {
        return userRepository.findById(id).orElseThrow();
    }

    // Update doctor profile
    @PutMapping("/{id}/profil")
    public User updateProfil(@PathVariable String id, @RequestBody Map<String, Object> updates) {
        User user = userRepository.findById(id).orElseThrow();
        if (updates.containsKey("nom")) user.setNom((String) updates.get("nom"));
        if (updates.containsKey("telephone")) user.setTelephone((String) updates.get("telephone"));
        if (updates.containsKey("adresseCabinet")) user.setAdresseCabinet((String) updates.get("adresseCabinet"));
        if (updates.containsKey("specialite")) user.setSpecialite((String) updates.get("specialite"));
        if (updates.containsKey("anneesExperience")) {
            user.setAnneesExperience(Integer.valueOf(updates.get("anneesExperience").toString()));
        }
        return userRepository.save(user);
    }
}