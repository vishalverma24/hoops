package com.hoops.match;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DrawSetupRepository extends JpaRepository<DrawSetup, UUID> {
    List<DrawSetup> findByTournamentId(UUID tournamentId);
}
