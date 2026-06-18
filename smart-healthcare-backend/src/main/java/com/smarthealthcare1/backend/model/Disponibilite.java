package com.smarthealthcare1.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import java.util.List;

@Data
public class Disponibilite {
    @Id
    private String id;
    private String medecinId;
    private String date;        // format: "2026-02-20"
    private List<String> creneaux; // ["08:00", "09:00", "10:00"]
}