package com.hoops.match;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchEventRepository extends JpaRepository<MatchEvent, UUID> {
    List<MatchEvent> findByMatchIdOrderByCreatedAtDesc(UUID matchId);

    Optional<MatchEvent> findByIdempotencyKey(String key);

    List<MatchEvent> findByMatchIdIn(java.util.Collection<UUID> matchIds);
}
