---
id: invoice-reconciliation
name: Invoice Reconciliation SOP
description: Three-way matching (PO, GRN, Invoice) and AP/AR aging review workflow.
triggers: ["invoice", "reconcile", "aging", "payable", "receivable"]
tags: ["finance", "reconciliation", "erp"]
---
# Invoice Reconciliation SOP

1. Fetch verified invoice and aging records using `erp_get_invoice_status`.
2. Perform three-way matching: PO quantity/rate vs Goods Receipt Note (GRN) vs Invoice.
3. Flag mismatches clearly in a structured table (`Invoice | PO | Variance | Aging Bucket | Next Action`).
4. Never compute GST/tax totals in prose; quote verified ERP totals only.
