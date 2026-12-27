---
id: coaching-knowledge
name: Coaching Knowledge SOP
description: Choose between the coaching knowledge base and live ERP tools for policy, licence process, how-to, course advice and coaching questions, and cite the source.
triggers: ["policy", "refund", "cancellation rule", "how to teach", "coaching tips", "RTO process"]
tags: ["coaching", "policy", "knowledge", "licence"]
---
# Coaching Knowledge SOP

## Knowledge or ERP tool

| The question is about | Use |
|---|---|
| A rule or policy: refund, cancellation, no-show, overdue fees | `search_coaching_knowledge` |
| How something is done: licence steps, documents, test day, breakdown steps, daily vehicle check | `search_coaching_knowledge` |
| How to teach or coach: clutch, hill start, nervous learner, lesson plan, feedback | `search_coaching_knowledge` |
| General learner questions and course advice | `search_coaching_knowledge` |
| A person, lesson, vehicle, payment, count, total or date | `erp_*` tools only |
| The live price or content of a course | `erp_list_courses` |
| Both, for example "Asha failed her test, what next?" | ERP tools for the record, then `search_coaching_knowledge` for the advice |

## Rules
1. Never use the knowledge base for facts about a real learner, vehicle, booking or amount.
2. Search with a short, specific phrase in English, whatever language the user writes in. Leave out names, phone numbers and other personal details.
3. Use only what the returned passages say. End with a line such as: Source: Fees, cancellation and refund policy › No-show.
4. If nothing relevant is returned, say the knowledge base does not cover it. Do not fill the gap from memory.
5. If the knowledge base and the ERP differ, for example on a price, the ERP is right. Mention the difference.
6. RTO rules and government fees change. Tell the user to confirm on the Sarathi portal.
7. Do not promise a refund amount. The owner decides it.
