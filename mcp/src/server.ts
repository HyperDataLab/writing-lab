import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { register as registerWriting } from "./tools/writing.js";
import { register as registerLiterature } from "./tools/literature.js";
import { register as registerBank } from "./tools/bank.js";

export function createServer() {
  const server = new McpServer({ name: "writing-lab-mcp", version: "0.1.0" });
  for (const register of [registerWriting, registerLiterature, registerBank]) register(server);
  return server;
}
