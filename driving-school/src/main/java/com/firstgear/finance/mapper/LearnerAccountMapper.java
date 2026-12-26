package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.dto.response.InstalmentResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.dto.response.MyAccountResponse;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.entity.LearnerAccount;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class LearnerAccountMapper {

    public DueResponse toDueResponse(LearnerAccount account) {
        return new DueResponse(
                account.getLearnerId(),
                account.getLearnerName(),
                account.getLearnerPhone(),
                account.getCourseName(),
                account.getTotalBilled(),
                account.getTotalPaid(),
                account.getTotalDue(),
                account.getOverdueAmount(),
                account.getNextDueOn(),
                account.getLastPaymentAt(),
                account.getNeedsSettlement()
        );
    }

    public MyAccountResponse toMyAccountResponse(
            LearnerAccount account,
            List<InvoiceSummaryResponse> invoices,
            List<InstalmentResponse> openInstalments,
            List<PaymentResponse> recentPayments
    ) {
        return new MyAccountResponse(
                account.getLearnerId(),
                account.getLearnerName(),
                account.getCourseName(),
                account.getTotalBilled(),
                account.getTotalPaid(),
                account.getTotalDue(),
                account.getOverdueAmount(),
                account.getNextDueOn(),
                account.getLastPaymentAt(),
                account.getNeedsSettlement(),
                invoices,
                openInstalments,
                recentPayments
        );
    }
}
