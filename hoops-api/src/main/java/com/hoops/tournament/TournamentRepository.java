package com.hoops.tournament;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TournamentRepository extends JpaRepository<Tournament, UUID> {
    List<Tournament> findByStatusNotAndCustomFalseOrderByStartDateDesc(TournamentStatus status);

    List<Tournament> findByCustomTrueOrderByCreatedAtDesc();

    /**
     * Deletes the tournament. The database cascades to its teams, rosters, games, score events, age groups and
     * scorer links. User accounts are kept.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "delete from tournament where id = :tid", nativeQuery = true)
    int deleteWithEverything(@Param("tid") UUID tournamentId);

    /** Removes the scorer from the tournament (the join row only). Returns rows deleted: 0 or 1. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "delete from tournament_scorer where tournament_id = :tid and user_id = :uid", nativeQuery = true)
    int removeScorer(@Param("tid") UUID tournamentId, @Param("uid") UUID userId);
}
