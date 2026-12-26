---
id: po-approval
name: Purchase Order Approval SOP
description: Rules and checklist for reviewing, holding, approving, or rejecting Purchase Orders.
triggers: ["purchase order", "approve po", "reject po", "po approval"]
tags: ["procurement", "approval", "erp"]
---
# Purchase Order Approval SOP

1. Always fetch verified PO data with `erp_get_po_summary` first.
2. Check vendor compliance, budget headroom, unit price variance, and duplicate PO risk.
3. **Never** approve or reject automatically — call `erp_propose_po_action` to return a preview diff with an idempotency key.
4. Ask the authorized approver (`procurement`, `finance`, `manager`, or `admin`) for explicit confirmation.
