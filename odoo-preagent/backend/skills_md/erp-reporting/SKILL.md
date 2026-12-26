---
id: erp-reporting
name: ERP Executive Reporting & PDF SOP
description: Compile verified ERP KPIs, diagrams, and PDFs cleanly.
triggers: ["report", "pdf", "board pack", "monthly summary", "kpi"]
tags: ["reporting", "pdf", "erp"]
---
# ERP Executive Reporting SOP

1. Gather verified figures from ERP read tools before drafting.
2. Draw process or trend diagrams with `generate_svg` first and reuse the returned markers inside the draft.
3. Save draft Markdown with `write_workspace_file` and compile via `create_pdf`.
4. Report only the verified `page_count` returned by `create_pdf`.
