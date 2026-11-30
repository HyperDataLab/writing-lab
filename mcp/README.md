# Writing Lab MCP

Stdio MCP server that exposes Writing Lab's writing core to any MCP client (Claude Desktop, Claude Code, Cursor).
It reuses the pure `src/core` logic (paragraph evaluation, meaning check, word diff) and adds literature lookup
(OpenAlex, Crossref) and a writing bank of section and move templates. It runs locally with your own LLM key and
does not touch Firestore or the Worker.

## Tools

| Group | Tool | What it does |
| --- | --- | --- |
| Writing (LLM) | `evaluate_paragraph` | Scores one paragraph on 5 dimensions with issues anchored to exact quotes |
| | `revise_paragraph` | Revises for selected issues, then runs the meaning check and diff |
| | `draft_paragraph` | Writes a paragraph from a claim and verbatim evidence; flags unsupported claims and facts |
| | `outline_section` | Outline of rhetorical moves (CARS for introductions), citations left as `[CITATION NEEDED]` |
| Assist (LLM, guarded) | `paraphrase_text` | Clarify, concise, formal or simplify rewrite with meaning check and diff (not for detector evasion) |
| | `translate_academic` | Vietnamese ↔ English academic translation; numbers and citations must survive; term glossary |
| | `abstract_from_sections` | Structured or unstructured abstract from supplied sections, word limit, invented facts flagged |
| | `review_manuscript` | Reviewer-style major/minor issues anchored to quotes, reviewer questions, move checklist |
| | `suggest_title` | 3–5 titles (descriptive, declarative, question) with keywords; new numbers flagged |
| Writing (offline) | `check_meaning` | Lost or added numbers and citations, lost hedging or negation, word diff |
| Pre-submission checks (offline) | `check_citations` | In-text citations vs reference list: unmatched, uncited, numeric range and order |
| | `check_abbreviations` | Acronyms used before definition, never defined, defined twice or barely used |
| | `text_statistics` | Sentence lengths, long sentences, passive candidates, Flesch readability (English) |
| | `scan_claim_strength` | Overclaiming boosters and hedges with offsets and softer alternatives |
| | `check_consistency` | US/UK spelling mix, number formatting, hyphenation and capitalisation variants |
| Literature | `search_literature`, `get_paper` | OpenAlex search and records with abstracts and APA citation |
| | `verify_reference` | Checks a free-text reference against OpenAlex and Crossref (never declares it fake) |
| | `format_citation` | APA, Vancouver or Harvard from metadata |
| Writing bank | `find_phrases`, `list_moves` | 333 original templates across 7 sections and 33 moves |

Resources: `writing-bank://sections`, `writing-bank://section/{section}`. Prompts: `write_introduction`, `write_discussion`.

## Run

```bash
npm install            # at repo root (workspaces)
npm run build:mcp      # bundles mcp/dist/cli.js
npm run smoke --workspace=@writing-lab/mcp
npm test --workspace=@writing-lab/mcp   # mock LLM server + live OpenAlex/Crossref (skips offline; live LLM only with WRITING_LLM_API_KEY)
```

Client config (Claude Desktop `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "writing-lab": {
      "command": "node",
      "args": ["/path/to/writing-lab/mcp/dist/cli.js"],
      "env": { "WRITING_LLM_API_KEY": "<9router key>", "WRITING_LLM_MODEL": "cx/gpt-6-luna" }
    }
  }
}
```

Environment: `WRITING_LLM_API_KEY` (required for the LLM tools), `WRITING_LLM_BASE_URL` (default 9router),
`WRITING_LLM_MODEL`, `OPENALEX_MAILTO` (optional, polite pool).
