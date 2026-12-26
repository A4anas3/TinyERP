package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.ClassBooking;
import com.firstgear.training.progress.entity.ClassBookingStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClassBookingRepository extends JpaRepository<ClassBooking, UUID> {

    List<ClassBooking> findBySessionId(UUID sessionId);

    Page<ClassBooking> findBySessionId(UUID sessionId, Pageable pageable);

    List<ClassBooking> findBySessionIdAndStatusNot(UUID sessionId, ClassBookingStatus status);

    Optional<ClassBooking> findBySessionIdAndLearnerIdAndStatusNot(
            UUID sessionId, UUID learnerId, ClassBookingStatus status);

    List<ClassBooking> findBySessionIdInAndLearnerIdAndStatusNot(
            Collection<UUID> sessionIds, UUID learnerId, ClassBookingStatus status);

    List<ClassBooking> findByLearnerId(UUID learnerId);

    List<ClassBooking> findByLearnerIdAndStatusIn(UUID learnerId, Collection<ClassBookingStatus> statuses);

    List<ClassBooking> findByPackageIdAndStatusAndStartsAtAfter(
            UUID packageId, ClassBookingStatus status, Instant after);

    long countByPackageIdAndSessionTypeAndStatusIn(
            UUID packageId, ClassSessionType sessionType, Collection<ClassBookingStatus> statuses);

    long countByLearnerIdAndSessionTypeAndStatus(
            UUID learnerId, ClassSessionType sessionType, ClassBookingStatus status);

    @Query("""
            SELECT COUNT(b) > 0 FROM ClassBooking b
            WHERE b.learnerId = :learnerId
              AND b.status = 'BOOKED'
              AND b.startsAt < :endsAt
              AND b.endsAt > :startsAt
            """)
    boolean existsLearnerTimeOverlap(
            @Param("learnerId") UUID learnerId,
            @Param("startsAt") Instant startsAt,
            @Param("endsAt") Instant endsAt
    );

    @Query("""
            SELECT b FROM ClassBooking b
            WHERE b.status = 'BOOKED'
              AND b.startsAt >= :fromAt
              AND b.startsAt < :toAt
            """)
    List<ClassBooking> findBookedBetween(@Param("fromAt") Instant fromAt, @Param("toAt") Instant toAt);

    long countBySessionIdAndStatus(UUID sessionId, ClassBookingStatus status);
}
