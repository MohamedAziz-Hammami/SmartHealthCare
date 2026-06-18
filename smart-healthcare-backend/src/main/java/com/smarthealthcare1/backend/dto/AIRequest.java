package com.smarthealthcare1.backend.dto;

import java.util.List;

public class AIRequest {
    private List<String> symptoms;

    public List<String> getSymptoms() { return symptoms; }
    public void setSymptoms(List<String> symptoms) { this.symptoms = symptoms; }
}