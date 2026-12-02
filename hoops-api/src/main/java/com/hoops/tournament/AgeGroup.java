package com.hoops.tournament;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One competition inside a tournament, e.g. "Under 16" (max age 16) or "Senior" (no limit). */
@Entity
@Table(name = "age_group")
@Getter
@Setter
@NoArgsConstructor
public class AgeGroup {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Tournament tournament;

    private String name;

    /** Oldest allowed age, inclusive. Null = no limit. */
    private Integer maxAge;

    private int sort;

    public AgeGroup(Tournament tournament, String name, Integer maxAge, int sort) {
        this.tournament = tournament;
        this.name = name;
        this.maxAge = maxAge;
        this.sort = sort;
    }

    public boolean allows(Integer age) {
        return maxAge == null || (age != null && age <= maxAge);
    }
}
