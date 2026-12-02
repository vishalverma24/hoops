package com.hoops.match;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MatchRepository extends JpaRepository<Match, UUID> {
    List<Match> findByTournamentIdOrderByScheduledAt(UUID tournamentId);

    List<Match> findByStatusOrderByScheduledAt(MatchStatus status);

    List<Match> findByScorerIdAndStatusNotOrderByScheduledAt(UUID scorerId, MatchStatus status);

    List<Match> findByStatusNotOrderByScheduledAt(MatchStatus status);

    boolean existsByTournamentId(UUID tournamentId);

    long countByTournamentIdAndStatusNot(UUID tournamentId, MatchStatus status);

    long countByTournamentId(UUID tournamentId);

    long countByTournamentIdAndStatus(UUID tournamentId, MatchStatus status);

    @Query("""
            select m from Match m
            where (m.homeTeam.id = :teamId or m.awayTeam.id = :teamId) and m.status <> com.hoops.match.MatchStatus.FINAL
            order by m.scheduledAt""")
    List<Match> upcomingForTeam(@Param("teamId") UUID teamId);
}
