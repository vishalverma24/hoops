package com.hoops.match;

import com.hoops.team.TeamMember;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "game_event")
@Getter
@Setter
@NoArgsConstructor
public class MatchEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(optional = false)
    private Match match;

    private String idempotencyKey;

    @Enumerated(EnumType.STRING)
    private Side side;

    @Enumerated(EnumType.STRING)
    private EventType type;

    private int period;
    private String clock;

    @ManyToOne
    private TeamMember member;

    private String playerName;
    private Integer jerseyNo;
    private String note;
    private UUID createdBy;
    private Instant createdAt = Instant.now();
}
