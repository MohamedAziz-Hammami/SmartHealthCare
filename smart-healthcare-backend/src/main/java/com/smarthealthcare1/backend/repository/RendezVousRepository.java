package com.smarthealthcare1.backend.repository;

import com.smarthealthcare1.backend.model.RendezVous;
import org.springframework.data.mongodb.repository.MongoRepository;
import java.util.List;

public interface RendezVousRepository extends MongoRepository<RendezVous, String> {
    List<RendezVous> findByPatientId(String patientId);
    List<RendezVous> findByMedecinId(String medecinId);
    List<RendezVous> findByMedecinIdAndStatut(String medecinId, String statut);
    List<RendezVous> findByPatientIdAndMedecinId(String patientId, String medecinId);
    List<RendezVous> findByPatientIdAndStatut(String patientId, String statut);
    List<RendezVous> findByMedecinIdAndShareAiDiagnosisTrue(String medecinId);
}