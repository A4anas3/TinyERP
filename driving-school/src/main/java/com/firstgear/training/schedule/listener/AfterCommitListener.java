package com.firstgear.training.schedule.listener;

import com.firstgear.training.schedule.service.ReassignmentRequestedEvent;
import com.firstgear.training.schedule.service.ReassignmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Fires after commit so each displaced lesson runs in its own REQUIRES_NEW transaction.
 * A clash while moving one lesson can never undo the leave or breakdown report.
 */
@Component
@RequiredArgsConstructor
public class AfterCommitListener {

    private final ReassignmentService reassignmentService;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onReassignmentRequested(ReassignmentRequestedEvent event) {
        reassignmentService.processEvent(event);
    }
}
