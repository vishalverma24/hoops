package com.hoops.team;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeamRepository extends JpaRepository<Team, UUID> {
    List<Team> findByTournamentIdOrderByName(UUID tournamentId);

    List<Team> findByTournamentIdAndStatusOrderByCreatedAt(UUID tournamentId, RegistrationStatus status);

    long countByTournamentIdAndStatus(UUID tournamentId, RegistrationStatus status);

    boolean existsByTournamentIdAndNameIgnoreCase(UUID tournamentId, String name);
}
