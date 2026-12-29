package com.hoops.tournament;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import com.hoops.user.AppUser;

@Entity
@Table(name = "tournament")
@Getter
@Setter
@NoArgsConstructor
public class Tournament {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String name;
    private String shortCode;

    @Enumerated(EnumType.STRING)
    private TournamentFormat format;

    @Enumerated(EnumType.STRING)
    private GameType gameType = GameType.FULL_COURT;

    @Enumerated(EnumType.STRING)
    private TournamentStatus status = TournamentStatus.PUBLISHED;

    private LocalDate startDate;
    private LocalDate endDate;
    private String venue;
    private int maxTeams;

    /** Courts the venue has: the default when drawing fixtures. */
    private int courts = 2;
    private boolean registrationOpen = true;
    private LocalDate registrationDeadline;

    @Embedded
    private TournamentRules rules = new TournamentRules();

    /** Cash prize pool in whole rupees; null = not announced. */
    private Long prizePool;

    /** Logo: a built-in image path from the website ("/logos/agra.webp") or a small uploaded image as a data URL. Null = none. */
    @jakarta.persistence.Column(columnDefinition = "text")
    private String logo;

    /** Wide banner shown on the tournament's page (data URL). Null = none. */
    @jakarta.persistence.Column(columnDefinition = "text")
    private String banner;

    /** Sponsor / partner logos, one data URL (or built-in path) per line, in order. Null = none. */
    @jakarta.persistence.Column(columnDefinition = "text")
    private String sponsorLogos;

    /** Team limit of one category (its own, else the tournament's). */
    public int maxTeams(AgeGroup g) {
        return g != null && g.getMaxTeams() != null ? g.getMaxTeams() : maxTeams;
    }

    private Instant createdAt = Instant.now();

    /** A custom match (one game the Admin set up by hand), stored as its own tiny tournament. Not listed with tournaments. */
    private boolean custom;

    /** Scorers added to this tournament by the Admin; only they (or an Admin) can be assigned its matches. */
    @ManyToMany
    @JoinTable(name = "tournament_scorer",
            joinColumns = @JoinColumn(name = "tournament_id"),
            inverseJoinColumns = @JoinColumn(name = "user_id"))
    private Set<AppUser> scorers = new HashSet<>();

    /** Age groups, each its own competition. Empty = one competition for everyone. */
    @OneToMany(mappedBy = "tournament", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sort")
    private List<AgeGroup> ageGroups = new ArrayList<>();

    public AgeGroup ageGroup(UUID id) {
        return ageGroups.stream().filter(g -> g.getId().equals(id)).findFirst().orElse(null);
    }
}
