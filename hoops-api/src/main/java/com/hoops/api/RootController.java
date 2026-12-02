package com.hoops.api;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RootController {
    @GetMapping("/")
    public Map<String, String> root() {
        return Map.of("service", "hoops-api", "docs", "/swagger-ui.html", "health", "/actuator/health");
    }
}
