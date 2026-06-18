package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.Specialty;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SpecialtyRepository extends MongoRepository<Specialty, String> {
}