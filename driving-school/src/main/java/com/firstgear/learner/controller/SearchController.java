package com.firstgear.learner.controller;

import com.firstgear.learner.dto.response.SearchResultResponse;
import com.firstgear.learner.service.SearchService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/search")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class SearchController {

    private final SearchService searchService;

    public SearchController(SearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping
    public List<SearchResultResponse> search(@RequestParam("q") String q) {
        return searchService.search(q);
    }
}
