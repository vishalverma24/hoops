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
}
