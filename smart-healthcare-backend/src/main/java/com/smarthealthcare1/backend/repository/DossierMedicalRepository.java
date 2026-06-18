package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.DossierMedical;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface DossierMedicalRepository extends MongoRepository<DossierMedical, String> {
    Optional<DossierMedical> findByPatientId(String patientId);
}