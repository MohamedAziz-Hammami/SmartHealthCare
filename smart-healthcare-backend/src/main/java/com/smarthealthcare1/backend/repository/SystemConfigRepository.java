package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.SystemConfig;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SystemConfigRepository extends MongoRepository<SystemConfig, String> {
}
