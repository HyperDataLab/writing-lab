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
| Writing (offline) | `check_meaning` | Lost or added numbers and citations, lost hedging or negation, word diff |
| Literature | `search_literature`, `get_paper` | OpenAlex search and records with abstracts and APA citation |
| | `verify_reference` | Checks a free-text reference against OpenAlex and Crossref (never declares it fake) |
| | `format_citation` | APA, Vancouver or Harvard from metadata |
| Writing bank | `find_phrases`, `list_moves` | 130 original templates across 7 sections and 28 moves |

Resources: `writing-bank://sections`, `writing-bank://section/{section}`. Prompts: `write_introduction`, `write_discussion`.

## Run

```bash
npm install            # at repo root (workspaces)
npm run build:mcp      # bundles mcp/dist/cli.js
npm run smoke --workspace=@writing-lab/mcp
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
