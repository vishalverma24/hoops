package com.hoops.team;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeamMemberRepository extends JpaRepository<TeamMember, UUID> {
    List<TeamMember> findByTeamIdOrderByJerseyNo(UUID teamId);

    List<TeamMember> findByTeamIdAndStatusOrderByJerseyNo(UUID teamId, RegistrationStatus status);

    List<TeamMember> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<TeamMember> findByTeamTournamentIdOrderByCreatedAtDesc(UUID tournamentId);

    Optional<TeamMember> findFirstByUserIdAndTeamTournamentIdAndStatusNot(UUID userId, UUID tournamentId, RegistrationStatus status);

    Optional<TeamMember> findFirstByTeamIdAndCaptainTrue(UUID teamId);

    long countByTeamIdAndStatus(UUID teamId, RegistrationStatus status);

    /** Everyone in the tournament with this phone number (to stop one player joining two teams). */
    List<TeamMember> findByTeamTournamentIdAndPhone(UUID tournamentId, String phone);

    List<TeamMember> findByTeamIdIn(Collection<UUID> teamIds);

    List<TeamMember> findByEmailIgnoreCase(String email);

    /** Roster entries whose email hashes to a public player key (see stats.PlayerKey). */
    @org.springframework.data.jpa.repository.Query(value = "select * from team_member where email is not null "
            + "and substr(encode(sha256(convert_to(lower(email), 'UTF8')), 'hex'), 1, 20) = :hash", nativeQuery = true)
    List<TeamMember> findByEmailHash(@org.springframework.data.repository.query.Param("hash") String hash);
}
