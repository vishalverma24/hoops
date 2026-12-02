package com.hoops.tournament;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TournamentRepository extends JpaRepository<Tournament, UUID> {
    List<Tournament> findByStatusNotOrderByStartDateDesc(TournamentStatus status);
}
