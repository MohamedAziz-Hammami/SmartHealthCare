package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.DoctorRequest;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DoctorRequestRepository extends MongoRepository<DoctorRequest, String> {
    List<DoctorRequest> findByMedecinId(String medecinId);
    List<DoctorRequest> findByStatus(String status);
    List<DoctorRequest> findByMedecinIdAndStatus(String medecinId, String status);
}
