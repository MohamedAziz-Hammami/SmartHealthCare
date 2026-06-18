package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.Prescription;
import org.springframework.data.mongodb.repository.MongoRepository;
import java.util.List;

public interface PrescriptionRepository extends MongoRepository<Prescription, String> {
    List<Prescription> findByPatientId(String patientId);
    List<Prescription> findByMedecinId(String medecinId);
    List<Prescription> findByRdvId(String rdvId);
    List<Prescription> findByRdvIdAndType(String rdvId, String type);
    List<Prescription> findByPatientIdAndType(String patientId, String type);
    List<Prescription> findByMedecinIdAndType(String medecinId, String type);
    List<Prescription> findByPatientIdAndTypeNot(String patientId, String type);
    List<Prescription> findByMedecinIdAndTypeNot(String medecinId, String type);
}