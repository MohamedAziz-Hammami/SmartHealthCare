package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.model.SystemConfig;
import com.smarthealthcare1.backend.model.User;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import com.smarthealthcare1.backend.repository.SystemConfigRepository;
import com.smarthealthcare1.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/system-config")
@CrossOrigin(origins = "http://localhost:4200")
public class SystemConfigController {

    private static final String GLOBAL_ID = "global";

    @Autowired
    private SystemConfigRepository systemConfigRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private UserRepository userRepository;

    @GetMapping
    public SystemConfig getConfig() {
        return systemConfigRepository.findById(GLOBAL_ID)
                .orElseGet(() -> systemConfigRepository.save(defaultConfig()));
    }

    @GetMapping("/global")
    public SystemConfig getConfigGlobal() {
        return getConfig();
    }

    @PutMapping
    public SystemConfig updateConfig(@RequestBody SystemConfig input) {
        SystemConfig base = systemConfigRepository.findById(GLOBAL_ID)
                .orElseGet(this::defaultConfig);

        // ── Snapshot old values BEFORE merge mutates base ──
        int oldDuration = base.getDureeCreneau();
        String oldHeureOuverture = base.getHeureOuverture();
        String oldHeureFermeture = base.getHeureFermeture();
        java.util.Map<String, Boolean> oldJoursActifs = base.getJoursActifs() != null
                ? new HashMap<>(base.getJoursActifs()) : new HashMap<>();

        SystemConfig merged = mergeWithDefaults(base, input);
        SystemConfig saved = systemConfigRepository.save(merged);

        // ── Detect changes and notify ──
        boolean durationChanged = oldDuration != saved.getDureeCreneau();
        boolean horairesChanged = !safeEquals(oldHeureOuverture, saved.getHeureOuverture())
                || !safeEquals(oldHeureFermeture, saved.getHeureFermeture());
        boolean joursChanged = !oldJoursActifs.equals(saved.getJoursActifs() != null
                ? saved.getJoursActifs() : new HashMap<>());

        if (durationChanged) {
            notifyMedecinsDurationChange(oldDuration, saved.getDureeCreneau());
        }
        if (horairesChanged || joursChanged) {
            notifyMedecinsHorairesChange(
                    oldHeureOuverture, saved.getHeureOuverture(),
                    oldHeureFermeture, saved.getHeureFermeture(),
                    oldJoursActifs, saved.getJoursActifs(),
                    horairesChanged, joursChanged);
        }

        return saved;
    }

    private boolean safeEquals(String a, String b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return a.equals(b);
    }

    private void notifyMedecinsDurationChange(int oldDuration, int newDuration) {
        String title = "⏱️ Durée RDV mise à jour";
        String message = "La durée des rendez-vous a été modifiée (" + oldDuration + " → " + newDuration + " min). ";
        message += "Vos disponibilités futures ont été recalculées automatiquement.";
        sendNotificationToAllMedecins(title, message);
    }

    private void notifyMedecinsHorairesChange(
            String oldOpen, String newOpen,
            String oldClose, String newClose,
            java.util.Map<String, Boolean> oldJours,
            java.util.Map<String, Boolean> newJours,
            boolean hoursChanged, boolean daysChanged) {

        String title = "🏥 Horaires de la clinique modifiés";
        StringBuilder sb = new StringBuilder();

        if (hoursChanged) {
            sb.append("Les horaires ont changé : ")
              .append(oldOpen != null ? oldOpen : "N/A").append("-")
              .append(oldClose != null ? oldClose : "N/A")
              .append(" → ")
              .append(newOpen != null ? newOpen : "N/A").append("-")
              .append(newClose != null ? newClose : "N/A").append(". ");
        }

        if (daysChanged) {
            sb.append("Les jours actifs ont été mis à jour. ");
        }

        sb.append("Veuillez vérifier vos disponibilités.");
        sendNotificationToAllMedecins(title, sb.toString());
    }

    private void sendNotificationToAllMedecins(String title, String message) {
        java.util.List<User> medecins = userRepository.findByRole("MEDECIN");
        for (User medecin : medecins) {
            Notification notif = new Notification();
            notif.setUserId(medecin.getId());
            notif.setTitre(title);
            notif.setMessage(message);
            notif.setType("SYSTEM");
            notif.setLu(false);
            notificationRepository.save(notif);
        }
    }

    private SystemConfig mergeWithDefaults(SystemConfig base, SystemConfig input) {
        SystemConfig config = base != null ? base : defaultConfig();
        config.setId(GLOBAL_ID);

        if (input != null) {
            config.setDelaiAnnulation(clamp(input.getDelaiAnnulation(), 1, 72, config.getDelaiAnnulation()));
            if (input.getHeureOuverture() != null) config.setHeureOuverture(input.getHeureOuverture());
            if (input.getHeureFermeture() != null) config.setHeureFermeture(input.getHeureFermeture());
            if (input.getJoursActifs() != null && !input.getJoursActifs().isEmpty()) {
                config.setJoursActifs(new HashMap<>(input.getJoursActifs()));
            }
            config.setDureeCreneau(input.getDureeCreneau() > 0 ? input.getDureeCreneau() : config.getDureeCreneau());
            config.setModeMaintenance(input.isModeMaintenance());
            if (input.getMessageMaintenance() != null) {
                config.setMessageMaintenance(input.getMessageMaintenance());
            }
            config.setDelaiAvantPriseRdv(clamp(input.getDelaiAvantPriseRdv(), 0, 720, config.getDelaiAvantPriseRdv()));
            config.setMaxRdvActifsPatient(clamp(input.getMaxRdvActifsPatient(), 1, 10, config.getMaxRdvActifsPatient()));
            config.setSanctionsAbsence(clamp(input.getSanctionsAbsence(), 1, 10, config.getSanctionsAbsence()));
            config.setDureeBlocageAbsence(clamp(input.getDureeBlocageAbsence(), 1, 24, config.getDureeBlocageAbsence() > 0 ? config.getDureeBlocageAbsence() : 6));
        }

        return config;
    }

    private int clamp(int value, int min, int max, int fallback) {
        if (value <= 0) return fallback;
        if (value < min) return min;
        if (value > max) return max;
        return value;
    }

    private SystemConfig defaultConfig() {
        SystemConfig config = new SystemConfig();
        config.setId(GLOBAL_ID);
        config.setDelaiAnnulation(24);
        config.setHeureOuverture("08:00");
        config.setHeureFermeture("17:00");
        Map<String, Boolean> jours = new HashMap<>();
        jours.put("lundi", true);
        jours.put("mardi", true);
        jours.put("mercredi", true);
        jours.put("jeudi", true);
        jours.put("vendredi", true);
        jours.put("samedi", false);
        jours.put("dimanche", false);
        config.setJoursActifs(jours);
        config.setDureeCreneau(30);
        config.setModeMaintenance(false);
        config.setMessageMaintenance("La plateforme est temporairement en maintenance. Veuillez réessayer plus tard.");
        config.setDelaiAvantPriseRdv(2);
        config.setMaxRdvActifsPatient(2);
        config.setSanctionsAbsence(3);
        config.setDureeBlocageAbsence(6);
        return config;
    }
}
