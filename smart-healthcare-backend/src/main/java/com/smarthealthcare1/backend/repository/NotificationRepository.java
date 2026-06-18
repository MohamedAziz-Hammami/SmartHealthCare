package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.Notification;
import org.springframework.data.mongodb.repository.MongoRepository;
import java.util.List;

public interface NotificationRepository extends MongoRepository<Notification, String> {
    List<Notification> findByUserIdOrderByDateEnvoiDesc(String userId);
    long countByUserIdAndLu(String userId, boolean lu);
}