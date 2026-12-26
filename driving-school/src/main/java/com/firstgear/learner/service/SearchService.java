package com.firstgear.learner.service;

import com.firstgear.learner.dto.response.SearchResultResponse;
import com.firstgear.learner.entity.Enquiry;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.repository.EnquiryRepository;
import com.firstgear.learner.repository.LearnerRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
public class SearchService {

    private final LearnerRepository learnerRepository;
    private final EnquiryRepository enquiryRepository;

    public SearchService(LearnerRepository learnerRepository, EnquiryRepository enquiryRepository) {
        this.learnerRepository = learnerRepository;
        this.enquiryRepository = enquiryRepository;
    }

    @Transactional(readOnly = true)
    public List<SearchResultResponse> search(String query) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String q = query.trim();
        List<SearchResultResponse> results = new ArrayList<>();
        List<Learner> learners = learnerRepository.quickSearch(q, PageRequest.of(0, 15));
        for (Learner l : learners) {
            results.add(new SearchResultResponse("LEARNER", l.getId(), l.getFullName(), l.getPhone(), l.getStatus().name()));
        }
        List<Enquiry> enquiries = enquiryRepository.quickSearch(q, PageRequest.of(0, 15));
        for (Enquiry e : enquiries) {
            results.add(new SearchResultResponse("ENQUIRY", e.getId(), e.getFullName(), e.getPhone(), e.getStatus().name()));
        }
        return results;
    }
}
