package com.smarthealthcare1.backend.controller;

import com.smarthealthcare1.backend.dto.AIRequest;
import com.smarthealthcare1.backend.dto.AIResponse;
import com.smarthealthcare1.backend.service.AIService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.HttpEntity;
import org.springframework.web.client.RestTemplate;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "http://localhost:4200")
public class AIController {

    @Autowired
    private AIService aiService;

    @Autowired
    private RestTemplate restTemplate;

    @PostMapping("/predict")
    public AIResponse predict(@RequestBody AIRequest request) {
        return aiService.predict(request);
    }

    @PostMapping("/suggest-prescription")
    public ResponseEntity<?> suggestPrescription(@RequestBody Map<String, Object> body) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            String json = new ObjectMapper().writeValueAsString(body);
            HttpEntity<String> entity = new HttpEntity<>(json, headers);
            ResponseEntity<Object> response = restTemplate.postForEntity(
                "http://127.0.0.1:5000/suggest-prescription",
                entity,
                Object.class
            );
            return ResponseEntity.ok(response.getBody());
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }
}