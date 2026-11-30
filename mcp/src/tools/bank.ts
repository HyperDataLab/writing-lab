import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { HEDGING_LEVELS, MOVES, PHRASES, SECTIONS, type Section } from "../bank/phrases.js";
import { errorResult, jsonResult, type Registrar } from "../types.js";

const sectionSchema = z.enum(SECTIONS);

function sectionSummary() {
  return SECTIONS.map((section) => ({
    section,
    uri: `writing-bank://section/${section}`,
    moves: MOVES.filter((m) => m.section === section).map((m) => m.move),
    count: PHRASES.filter((p) => p.section === section).length,
  }));
}

const WORKFLOW = (kind: string) => `Follow this workflow strictly:
1. Call outline_section (section: "${kind}") to plan the rhetorical moves and the order of paragraphs.
2. For each move, call find_phrases (section: "${kind}", move: <move>) — use list_moves first if you need the move keys — and pick suitable templates. Adapt the templates; never paste placeholders.
3. Draft each move with draft_paragraph, using ONLY the evidence and sources supplied above. Do not invent findings, statistics or citations; where evidence is missing, insert a [TODO: evidence needed] marker.
4. Run evaluate_paragraph on every draft, then revise_paragraph to address the feedback.
5. Call verify_reference for every reference cited. Remove or flag any reference that cannot be verified.
Finally, return the assembled section plus a list of verified references and any open TODOs.`;

export const register: Registrar = (server) => {
  server.registerTool(
    "find_phrases",
    {
      title: "Find academic phrases",
      description:
        "Search the writing bank of reusable academic sentence templates by section, rhetorical move, keyword and hedging level. Templates use [placeholders].",
      inputSchema: {
        section: sectionSchema.optional(),
        move: z.string().optional().describe("Move key, e.g. establish_niche (see list_moves)"),
        query: z.string().optional().describe("Keyword(s) matched against function and template"),
        hedgingLevel: z.enum(HEDGING_LEVELS).optional(),
        limit: z.number().int().min(1).max(200).optional().default(15),
      },
    },
    async ({ section, move, query, hedgingLevel, limit }) => {
      try {
        const terms = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
        const scored = PHRASES.filter(
          (p) =>
            (!section || p.section === section) &&
            (!move || p.move === move) &&
            (!hedgingLevel || p.hedgingLevel === hedgingLevel),
        )
          .map((p) => {
            const hay = `${p.function} ${p.template} ${p.move} ${p.note ?? ""}`.toLowerCase();
            return { p, score: terms.filter((t) => hay.includes(t)).length };
          })
          .filter(({ score }) => terms.length === 0 || score > 0)
          .sort((a, b) => b.score - a.score);
        const phrases = scored.slice(0, limit ?? 15).map(({ p }) => p);
        return jsonResult({ total: scored.length, returned: phrases.length, phrases });
      } catch (e) {
        return errorResult(e);
      }
    },
  );

  server.registerTool(
    "list_moves",
    {
      title: "List rhetorical moves",
      description: "List rhetorical moves in the writing bank (optionally for one section) with description, Vietnamese note and template count.",
      inputSchema: { section: sectionSchema.optional() },
    },
    async ({ section }) => {
      try {
        const moves = MOVES.filter((m) => !section || m.section === section).map((m) => ({
          ...m,
          count: PHRASES.filter((p) => p.section === m.section && p.move === m.move).length,
        }));
        return jsonResult({ moves });
      } catch (e) {
        return errorResult(e);
      }
    },
  );

  server.registerResource(
    "writing-bank-sections",
    "writing-bank://sections",
    { title: "Writing bank sections", description: "Sections of the academic phrase bank with their moves and counts", mimeType: "application/json" },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(sectionSummary(), null, 2) }],
    }),
  );

  server.registerResource(
    "writing-bank-section",
    new ResourceTemplate("writing-bank://section/{section}", {
      list: async () => ({
        resources: SECTIONS.map((s) => ({ uri: `writing-bank://section/${s}`, name: `writing-bank: ${s}`, mimeType: "application/json" })),
      }),
      complete: { section: (value) => SECTIONS.filter((s) => s.startsWith(value ?? "")) },
    }),
    { title: "Writing bank section", description: "All phrase templates and moves for one section", mimeType: "application/json" },
    async (uri, { section }) => {
      const s = String(Array.isArray(section) ? section[0] : section) as Section;
      if (!SECTIONS.includes(s)) throw new Error(`Unknown section "${s}". Valid: ${SECTIONS.join(", ")}`);
      const body = {
        section: s,
        moves: MOVES.filter((m) => m.section === s),
        phrases: PHRASES.filter((p) => p.section === s),
      };
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(body, null, 2) }] };
    },
  );

  server.registerPrompt(
    "write_introduction",
    {
      title: "Write an Introduction (CARS)",
      description: "Draft an evidence-grounded Introduction following the CARS model using the writing-lab tools.",
      argsSchema: {
        topic: z.string().describe("Research topic"),
        gap: z.string().describe("The research gap / niche, with supporting sources"),
        contribution: z.string().describe("What this study does and contributes"),
      },
    },
    ({ topic, gap, contribution }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Write the Introduction of an academic paper using the CARS model (Move 1: establish_territory, Move 2: establish_niche, Move 3: occupy_niche).

Topic: ${topic}
Gap: ${gap}
Contribution: ${contribution}

${WORKFLOW("introduction")}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "write_discussion",
    {
      title: "Write a Discussion",
      description: "Draft an evidence-grounded Discussion section using the writing-lab tools.",
      argsSchema: {
        mainFinding: z.string().describe("Main finding(s) of the study"),
        priorWork: z.string().describe("Prior studies to compare with, with references"),
        limitations: z.string().describe("Known limitations of the study"),
      },
    },
    ({ mainFinding, priorWork, limitations }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Write the Discussion section of an academic paper with the moves restate_findings, interpret, compare_prior_work, limitations and implications (use hedging appropriate to the strength of the evidence).

Main finding: ${mainFinding}
Prior work: ${priorWork}
Limitations: ${limitations}

${WORKFLOW("discussion")}`,
          },
        },
      ],
    }),
  );
};
