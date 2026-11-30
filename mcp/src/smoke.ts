/** Light smoke test: lists tools/resources/prompts and runs the offline tools over an in-memory transport. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "./server.js";

const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
await createServer().connect(serverSide);
const client = new Client({ name: "smoke", version: "0" });
await client.connect(clientSide);
const tools = await client.listTools();
console.log("tools:", tools.tools.map((t) => t.name).join(", "));
console.log("prompts:", (await client.listPrompts()).prompts.map((p) => p.name).join(", "));
console.log("resources:", (await client.listResources()).resources.map((r) => r.uri).join(", "));
const meaning = await client.callTool({ name: "check_meaning", arguments: { original: "Scores rose by 12% (Smith, 2020), which may reflect practice.", revised: "Scores rose by 15%, reflecting practice." } });
console.log("check_meaning passed:", (meaning.structuredContent as { passed?: boolean })?.passed);
const phrases = await client.callTool({ name: "find_phrases", arguments: { section: "introduction", query: "gap", limit: 3 } });
console.log("find_phrases:", JSON.stringify(phrases.structuredContent).slice(0, 300));
await client.close();
