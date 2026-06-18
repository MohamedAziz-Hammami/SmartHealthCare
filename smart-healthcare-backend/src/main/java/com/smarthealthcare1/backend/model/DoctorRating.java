package com.smarthealthcare1.backend.model;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class DoctorRating {
    private String id;
    private String patientId;
    private String patientNom;
    private Integer stars;
    private String comment;
    private Boolean anonymous;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
