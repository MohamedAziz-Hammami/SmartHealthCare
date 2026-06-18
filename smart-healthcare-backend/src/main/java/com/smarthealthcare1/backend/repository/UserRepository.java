package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.User;
import org.springframework.data.mongodb.repository.MongoRepository;
import java.util.List;        // 👈 THIS WAS MISSING
import java.util.Optional;

public interface UserRepository extends MongoRepository<User, String> {
    Optional<User> findByEmail(String email);
    Optional<User> findByResetToken(String resetToken);
    boolean existsByEmail(String email);
    List<User> findByRole(String role);
    List<User> findByRoleAndSpecialite(String role, String specialite);
}