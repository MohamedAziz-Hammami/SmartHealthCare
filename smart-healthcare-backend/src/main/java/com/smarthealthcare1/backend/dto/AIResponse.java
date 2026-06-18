package com.smarthealthcare1.backend.dto;

public class AIResponse {
    private String disease;
    private double confidence;
    private String specialist;

    public String getDisease() { return disease; }
    public void setDisease(String disease) { this.disease = disease; }

    public double getConfidence() { return confidence; }
    public void setConfidence(double confidence) { this.confidence = confidence; }

    public String getSpecialist() { return specialist; }
    public void setSpecialist(String specialist) { this.specialist = specialist; }
}