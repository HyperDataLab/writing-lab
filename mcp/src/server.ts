import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { register as registerWriting } from "./tools/writing.js";
import { register as registerLiterature } from "./tools/literature.js";
import { register as registerBank } from "./tools/bank.js";
import { register as registerAssist } from "./tools/assist.js";
import { register as registerAnalysis } from "./tools/analysis.js";

export function createServer() {
  const server = new McpServer({ name: "writing-lab-mcp", version: "0.2.0" });
  for (const register of [registerWriting, registerAssist, registerAnalysis, registerLiterature, registerBank]) register(server);
  return server;
}
