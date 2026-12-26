package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.SettleAccountRequest;
import com.firstgear.finance.dto.response.CreditNoteResponse;
import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.dto.response.MyAccountResponse;
import com.firstgear.finance.dto.response.SettlementResponse;
import com.firstgear.finance.service.LearnerAccountService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AccountController {

    private final LearnerAccountService learnerAccountService;

    @GetMapping("/dues")
    public PageResponse<DueResponse> listDues(
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "overdueAmount", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return learnerAccountService.getDues(q, pageable);
    }

    @GetMapping("/me/account")
    public MyAccountResponse getMyAccount() {
        return learnerAccountService.getMyAccount();
    }

    @GetMapping("/me/children/{learnerId}/account")
    public MyAccountResponse getChildAccount(@PathVariable UUID learnerId) {
        return learnerAccountService.getChildAccount(learnerId);
    }

    @PostMapping("/accounts/{learnerId}/settle")
    public SettlementResponse settleAccount(
            @PathVariable UUID learnerId,
            @Valid @RequestBody(required = false) SettleAccountRequest request
    ) {
        return learnerAccountService.settleAccount(learnerId, request);
    }

    @GetMapping("/accounts/{learnerId}/credit-notes")
    public List<CreditNoteResponse> getCreditNotes(@PathVariable UUID learnerId) {
        return learnerAccountService.getCreditNotes(learnerId);
    }
}
