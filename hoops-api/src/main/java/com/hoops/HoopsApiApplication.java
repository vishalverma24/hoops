package com.hoops;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class HoopsApiApplication {
    public static void main(String[] args) {
        SpringApplication.run(HoopsApiApplication.class, args);
    }
}
