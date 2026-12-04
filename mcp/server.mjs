#!/usr/bin/env node
/**
 * canvas-tool MCP server — stdio transport (Local CLI / Desktop).
 * Runs against the shared lib/mcp-core.mjs engine.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  PROTOCOL_VERSION,
  SERVER_INFO,
  TOOLS,
  callTool,
} from "../lib/mcp-core.mjs";

function getInstructions() {
  const p = join(process.cwd(), "CANVAS_TOOL_INSTRUCTIONS.md");
  if (existsSync(p)) {
    try {
      return readFileSync(p, "utf8");
    } catch (_) {}
  }
  return "Canvas Tool MCP: Vector design and flex auto-layout environment.";
}

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function handleMessage(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;
  const { id, method } = msg;
  const isNotification = id === undefined || id === null;
  if (typeof method !== "string") return;
  if (method.startsWith("notifications/")) return;

  switch (method) {
    case "initialize":
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, prompts: {} },
          serverInfo: SERVER_INFO,
          instructions: getInstructions(),
        },
      });
      return;
    case "ping":
      send({ jsonrpc: "2.0", id, result: {} });
      return;
    case "prompts/list":
      send({
        jsonrpc: "2.0",
        id,
        result: {
          prompts: [
            {
              name: "design_system_instructions",
              description:
                "Comprehensive design rules, auto-layout flex model, typography hierarchy, and UI component recipes for canvas-tool.",
            },
          ],
        },
      });
      return;
    case "prompts/get":
      send({
        jsonrpc: "2.0",
        id,
        result: {
          description: "Canvas Tool AI Design Guidelines",
          messages: [
            {
              role: "user",
              content: { type: "text", text: getInstructions() },
            },
          ],
        },
      });
      return;
    case "tools/list":
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    case "tools/call":
      send({ jsonrpc: "2.0", id, result: callTool(msg.params ?? {}) });
      return;
    default:
      if (!isNotification) {
        send({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
      }
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    try {
      handleMessage(msg);
    } catch (err) {
      if (msg && msg.id != null) {
        send({
          jsonrpc: "2.0",
          id: msg.id,
          error: { code: -32603, message: `Internal error: ${err.message}` },
        });
      }
    }
  }
});
process.stdin.on("end", () => process.exit(0));
