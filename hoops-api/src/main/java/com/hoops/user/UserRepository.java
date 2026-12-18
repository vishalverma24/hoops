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

    /** Phone numbers are unique per account, like emails. */
    Optional<AppUser> findByPhone(String phone);

    /** Throws if another account already has this phone number. owner: the account setting it (null for a new one). */
    default void requirePhoneFree(String phone, UUID owner) {
        if (phone == null || phone.isBlank()) return;
        findByPhone(phone).filter(u -> !u.getId().equals(owner)).ifPresent(u -> {
            throw com.hoops.common.ApiException.conflict("Phone " + phone + " already belongs to another account");
        });
    }

    /**
     * A roster player's phone may belong to an account only if it's the same person (same email): one person, one
     * phone. email: the player's email, or null.
     */
    default void requirePhoneMatchesEmail(String phone, String email, String who) {
        if (phone == null || phone.isBlank()) return;
        findByPhone(phone).filter(u -> email == null || !u.getEmail().equalsIgnoreCase(email.trim())).ifPresent(u -> {
            throw com.hoops.common.ApiException.conflict(who + ": phone " + phone + " belongs to another user's account"
                    + (email == null ? ". Add this player's email if it's them." : "."));
        });
    }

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
