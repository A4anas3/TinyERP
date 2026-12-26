"""Shared presentation instructions for the two chat orchestrators."""

CHAT_REPLY_FORMAT = """
For ordinary chat, emphasize a few key phrases or numbers with **bold**. Keep simple answers brief.
When explaining several facts, comparing options or showing a process, put a compact visual
beside the relevant explanation, then continue with your interpretation or next step.
Use a normal Markdown table with a header, separator row, blank lines around it and 2–6 short rows.
Use | Metric | Value | Detail | for colored summary cards, | Option | Key point | Detail | for
comparison cards, or | Step | Detail | for a vertical process diagram. Keep values under 28
characters and details under 100. Use plain text in cells. Never invent figures to fill a card.
Use regular tables for detailed data. Respect requested formats and required skill templates.
For interactive views, copy the exact placement marker from each successful render_a2ui_surface
result in this turn once, on a line by itself near its explanation. Never fabricate markers.
Do not use raw HTML, CSS or scripts for layout. These formatting hints do not apply to files or PDFs.
""".strip()
