package com.smarthealthcare1.backend.config;

import com.smarthealthcare1.backend.model.Specialty;
import com.smarthealthcare1.backend.repository.SpecialtyRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class SpecialtySeeder implements CommandLineRunner {

    @Autowired
    private SpecialtyRepository specialtyRepository;

    private static final List<String> DEFAULT_SPECIALTIES = Arrays.asList(
        "Cardiologie", "Dermatologie", "Gastro-entérologie", "Médecine générale",
        "Neurologie", "Ophtalmologie", "Orthopédie", "Pédiatrie", "Psychiatrie",
        "Rhumatologie", "Urologie", "ORL", "Gynécologie",
        "Endocrinologie", "Pneumologie", "Dentiste"
    );

    @Override
    public void run(String... args) {
        List<Specialty> existing = specialtyRepository.findAll();
        Set<String> existingNames = existing.stream()
            .map(Specialty::getName)
            .collect(Collectors.toSet());

        // Only add missing defaults — never delete user-added specialties
        for (String name : DEFAULT_SPECIALTIES) {
            if (!existingNames.contains(name)) {
                Specialty s = new Specialty();
                s.setName(name);
                specialtyRepository.save(s);
            }
        }
    }
}
