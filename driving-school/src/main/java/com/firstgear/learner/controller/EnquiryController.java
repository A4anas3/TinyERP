package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.AddFollowUpRequest;
import com.firstgear.learner.dto.request.BookTrialRequest;
import com.firstgear.learner.dto.request.CancelTrialRequest;
import com.firstgear.learner.dto.request.ConvertEnquiryRequest;
import com.firstgear.learner.dto.request.CreateEnquiryRequest;
import com.firstgear.learner.dto.request.MarkEnquiryLostRequest;
import com.firstgear.learner.dto.request.ReopenEnquiryRequest;
import com.firstgear.learner.dto.request.UpdateEnquiryRequest;
import com.firstgear.learner.dto.response.EnquiryDetailResponse;
import com.firstgear.learner.dto.response.EnquirySummaryResponse;
import com.firstgear.learner.dto.response.FollowUpResponse;
import com.firstgear.learner.dto.response.LearnerDetailResponse;
import com.firstgear.learner.dto.response.LearnerMatchResponse;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.service.EnquiryService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/enquiries")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class EnquiryController {

    private final EnquiryService enquiryService;

    public EnquiryController(EnquiryService enquiryService) {
        this.enquiryService = enquiryService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EnquiryDetailResponse create(@Valid @RequestBody CreateEnquiryRequest request) {
        return enquiryService.create(request);
    }

    @GetMapping
    public PageResponse<EnquirySummaryResponse> list(
            @RequestParam(required = false) EnquiryStatus status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean followUpDue,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return enquiryService.list(status, q, followUpDue, pageable);
    }

    @GetMapping("/{id}")
    public EnquiryDetailResponse getDetail(@PathVariable UUID id) {
        return enquiryService.getDetail(id);
    }

    @PatchMapping("/{id}")
    public EnquiryDetailResponse update(@PathVariable UUID id,
                                        @Valid @RequestBody UpdateEnquiryRequest request) {
        return enquiryService.update(id, request);
    }

    @PostMapping("/{id}/follow-ups")
    @ResponseStatus(HttpStatus.CREATED)
    public FollowUpResponse addFollowUp(@PathVariable UUID id,
                                        @Valid @RequestBody AddFollowUpRequest request) {
        return enquiryService.addFollowUp(id, request);
    }

    @PostMapping("/{id}/trial")
    public EnquiryDetailResponse bookTrial(@PathVariable UUID id,
                                           @Valid @RequestBody BookTrialRequest request) {
        return enquiryService.bookTrial(id, request);
    }

    @PostMapping("/{id}/trial/cancel")
    public EnquiryDetailResponse cancelTrial(@PathVariable UUID id,
                                             @Valid @RequestBody(required = false) CancelTrialRequest request) {
        return enquiryService.cancelTrial(id, request);
    }

    @PostMapping("/{id}/learner-matches")
    public List<LearnerMatchResponse> learnerMatches(@PathVariable UUID id,
            @Valid @RequestBody(required = false) ConvertEnquiryRequest request) {
        return enquiryService.learnerMatches(id, request);
    }

    @PostMapping("/{id}/convert")
    public LearnerDetailResponse convert(@PathVariable UUID id,
                                         @Valid @RequestBody(required = false) ConvertEnquiryRequest request) {
        return enquiryService.convert(id, request);
    }

    @PostMapping("/{id}/lost")
    public EnquiryDetailResponse markLost(@PathVariable UUID id,
                                          @Valid @RequestBody MarkEnquiryLostRequest request) {
        return enquiryService.markLost(id, request);
    }

    @PostMapping("/{id}/reopen")
    public EnquiryDetailResponse reopen(@PathVariable UUID id,
                                        @Valid @RequestBody ReopenEnquiryRequest request) {
        return enquiryService.reopen(id, request);
    }
}
