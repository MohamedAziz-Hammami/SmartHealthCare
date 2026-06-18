package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.model.Notification;
import com.smarthealthcare1.backend.repository.NotificationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
@CrossOrigin(origins = "http://localhost:4200")
public class NotificationController {

    @Autowired
    private NotificationRepository notificationRepository;

    @GetMapping("/user/{userId}")
    public List<Notification> getByUser(@PathVariable String userId) {
        return notificationRepository.findByUserIdOrderByDateEnvoiDesc(userId);
    }

    @GetMapping("/user/{userId}/count")
    public Map<String, Long> getUnreadCount(@PathVariable String userId) {
        long count = notificationRepository.countByUserIdAndLu(userId, false);
        return Map.of("count", count);
    }

    @PostMapping
    public Notification createNotification(@RequestBody Notification notification) {
        return notificationRepository.save(notification);
    }

    @PutMapping("/{id}/lire")
    public Notification markAsRead(@PathVariable String id) {
        Notification notif = notificationRepository.findById(id).orElseThrow();
        notif.setLu(true);
        return notificationRepository.save(notif);
    }

    @PutMapping("/user/{userId}/lire-tout")
    public void markAllAsRead(@PathVariable String userId) {
        List<Notification> notifs = notificationRepository.findByUserIdOrderByDateEnvoiDesc(userId);
        notifs.forEach(n -> n.setLu(true));
        notificationRepository.saveAll(notifs);
    }
}