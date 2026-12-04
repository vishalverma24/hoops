package com.hoops.user;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;

public interface UserRepository extends JpaRepository<AppUser, UUID> {
    Optional<AppUser> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByRole(Role role);

    List<AppUser> findByRoleOrderByName(Role role);

    List<AppUser> findAllByOrderByNameAsc();

    long countByRole(Role role);

    /** Before deleting an account: keep roster entries (by name) but drop the link to the login. */
    @Modifying(flushAutomatically = true)
    @Query(value = "update team_member set user_id = null where user_id = :uid", nativeQuery = true)
    int detachFromRosters(@Param("uid") UUID userId);

    /** Before deleting an account: matches they were assigned to score lose their scorer. */
    @Modifying(flushAutomatically = true)
    @Query(value = "update game set scorer_id = null where scorer_id = :uid", nativeQuery = true)
    int unassignFromGames(@Param("uid") UUID userId);

    @Query(value = "select count(*) from team_member where user_id = :uid and status <> 'REJECTED'", nativeQuery = true)
    long rosterCount(@Param("uid") UUID userId);

    @Query(value = "select count(*) from team_member where user_id = :uid and captain and status <> 'REJECTED'", nativeQuery = true)
    long captainCount(@Param("uid") UUID userId);

    @Query(value = "select count(*) from tournament_scorer where user_id = :uid", nativeQuery = true)
    long scorerInCount(@Param("uid") UUID userId);
}
