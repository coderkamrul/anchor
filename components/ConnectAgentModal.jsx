"use client";

import { useState, useEffect } from "react";
import {
  Check,
  Copy,
  Globe,
  Terminal,
  Sparkles,
  ExternalLink,
  X,
  Wrench,
  Layers,
  Palette,
  FolderOpen,
  FileCode2,
  BookOpen,
} from "lucide-react";

const AGENTS = [
  {
    id: "claude",
    name: "Claude Desktop",
    target: "Claude Desktop",
    configPath: "claude_desktop_config.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        <line x1="4.93" y1="19.07" x2="19.07" y2="4.93" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              mcpServers: {
                "canvas-tool": {
                  type: "sse",
                  url: `${origin}/api/mcp?transport=sse`,
                },
              },
            }
          : {
              mcpServers: {
                "canvas-tool": {
                  type: "stdio",
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "claude-code",
    name: "Claude Code CLI",
    target: "Claude Code",
    configPath: "Terminal / .mcp.json",
    icon: <Terminal size={16} />,
    getSnippet: (origin, mode) =>
      mode === "web"
        ? `claude mcp add --transport http canvas-tool ${origin}/api/mcp`
        : `claude mcp add canvas-tool -- node "\${PROJECT_PATH}/mcp/server.mjs"`,
  },
  {
    id: "cursor",
    name: "Cursor",
    target: "Cursor",
    configPath: ".cursor/mcp.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21 16-9 5-9-5V8l9-5 9 5v8Z" />
        <path d="M12 3v18" />
        <path d="m3 8 9 5 9-5" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              mcpServers: {
                "canvas-tool": {
                  url: `${origin}/api/mcp`,
                },
              },
            }
          : {
              mcpServers: {
                "canvas-tool": {
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "antigravity",
    name: "Antigravity",
    target: "Antigravity",
    configPath: "mcp_config.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 22h20L12 2z" />
        <path d="M6.5 15h11" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              mcpServers: {
                "canvas-tool": {
                  type: "sse",
                  url: `${origin}/api/mcp?transport=sse`,
                },
              },
            }
          : {
              mcpServers: {
                "canvas-tool": {
                  type: "stdio",
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "vscode",
    name: "VS Code",
    target: "VS Code",
    configPath: ".vscode/mcp.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16.5 3.5L8 10.5L3.5 7L2 8.5L6.5 12L2 15.5L3.5 17L8 13.5L16.5 20.5L22 17.5V6.5L16.5 3.5Z" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              servers: {
                "canvas-tool": {
                  type: "http",
                  url: `${origin}/api/mcp`,
                },
              },
            }
          : {
              servers: {
                "canvas-tool": {
                  type: "stdio",
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "copilot",
    name: "GitHub Copilot",
    target: "GitHub Copilot",
    configPath: ".vscode/mcp.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="5" width="16" height="14" rx="4" />
        <line x1="8" y1="12" x2="10" y2="12" />
        <line x1="14" y1="12" x2="16" y2="12" />
        <path d="M9 2v3" />
        <path d="M15 2v3" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              servers: {
                "canvas-tool": {
                  type: "http",
                  url: `${origin}/api/mcp`,
                },
              },
            }
          : {
              servers: {
                "canvas-tool": {
                  type: "stdio",
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "opencode",
    name: "OpenCode",
    target: "OpenCode",
    configPath: "opencode.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              mcp: {
                "canvas-tool": {
                  type: "remote",
                  url: `${origin}/api/mcp`,
                },
              },
            }
          : {
              mcp: {
                "canvas-tool": {
                  type: "local",
                  command: ["node", "${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
  {
    id: "codex",
    name: "Codex",
    target: "Codex",
    configPath: "~/.codex/config.toml",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a10 10 0 0 1 10 10c0 5.52-4.48 10-10 10S2 17.52 2 12 6.48 2 12 2Z" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      mode === "web"
        ? `[mcp_servers.canvas-tool]\nurl = "${origin}/api/mcp"`
        : `[mcp_servers.canvas-tool]\ncommand = "node"\nargs = ["\${PROJECT_PATH}/mcp/server.mjs"]`,
  },
  {
    id: "other",
    name: "Generic MCP",
    target: "any MCP client",
    configPath: "mcp.json",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </svg>
    ),
    getSnippet: (origin, mode) =>
      JSON.stringify(
        mode === "web"
          ? {
              mcpServers: {
                "canvas-tool": {
                  type: "sse",
                  url: `${origin}/api/mcp?transport=sse`,
                  httpUrl: `${origin}/api/mcp`,
                },
              },
            }
          : {
              mcpServers: {
                "canvas-tool": {
                  type: "stdio",
                  command: "node",
                  args: ["${PROJECT_PATH}/mcp/server.mjs"],
                },
              },
            },
        null,
        2,
      ),
  },
];

const TOOL_GROUPS = [
  {
    title: "Files",
    icon: FolderOpen,
    tools: ["list_files", "read_file", "create_file", "duplicate_file", "delete_file"],
  },
  {
    title: "Pages",
    icon: FileCode2,
    tools: ["list_pages", "create_page", "update_page", "delete_page"],
  },
  {
    title: "Nodes & Trees",
    icon: Layers,
    tools: [
      "list_nodes",
      "get_node",
      "add_node",
      "create_tree",
      "update_node",
      "batch_update_nodes",
      "duplicate_node",
      "reparent_node",
      "delete_node",
    ],
  },
  {
    title: "Design Tokens",
    icon: Palette,
    tools: ["list_tokens", "add_token", "update_token", "delete_token"],
  },
];

export default function ConnectAgentModal({ onClose }) {
  const [selectedAgentId, setSelectedAgentId] = useState("claude");
  const [connectionMode, setConnectionMode] = useState("web"); // "web" | "desktop"
  const [activeTab, setActiveTab] = useState("setup"); // "setup" | "tools"
  const [copiedKey, setCopiedKey] = useState(null);
  const [origin, setOrigin] = useState("http://localhost:3100");
  const [serverMeta, setServerMeta] = useState({
    server: "canvas-tool",
    version: "1.1.0",
    protocolVersion: "2024-11-05",
    status: "checking",
    toolsCount: 22,
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    const controller = new AbortController();
    fetch("/api/mcp", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setServerMeta({
          server: data.server || "canvas-tool",
          version: data.version || "1.1.0",
          protocolVersion: data.protocolVersion || "2024-11-05",
          status: data.status || "online",
          toolsCount: data.toolsCount ?? 22,
        });
      })
      .catch(() => {
        setServerMeta((prev) => ({
          ...prev,
          status: prev.status === "checking" ? "offline" : prev.status,
        }));
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const selectedAgent = AGENTS.find((a) => a.id === selectedAgentId) || AGENTS[0];
  const configSnippet = selectedAgent.getSnippet(origin, connectionMode);

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyInstructions = async () => {
    try {
      const res = await fetch("/api/mcp?instructions=true");
      const txt = await res.text();
      await copyText("instructions", txt);
    } catch {
      // ignore
    }
  };

  const httpEndpoint = `${origin}/api/mcp`;
  const sseEndpoint = `${origin}/api/mcp?transport=sse`;
  const isOnline = serverMeta.status === "online";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150 select-none font-sans"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[800px] rounded-2xl border border-[var(--line)] bg-[var(--surface-content)] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150 text-[var(--text-1)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Header */}
        <div className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--surface-panel)]/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] flex items-center justify-center shrink-0 shadow-2xs">
              <Sparkles size={15} className="text-[var(--accent)]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-1)] tracking-tight truncate">
                  Connect AI Agent
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] shrink-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isOnline
                        ? "bg-emerald-500"
                        : serverMeta.status === "checking"
                        ? "bg-amber-400 animate-pulse"
                        : "bg-zinc-400"
                    }`}
                  />
                  <span>MCP v{serverMeta.version}</span>
                  <span className="opacity-40">•</span>
                  <span className="tabular-nums">{serverMeta.toolsCount} tools</span>
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-2)] truncate mt-0.5">
                Build canvases, flex/grid hierarchies, shaders, and design tokens via Model Context Protocol
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mode Switcher */}
            <div className="flex items-center rounded-lg bg-[var(--surface-hover)] p-0.5 border border-[var(--line)] text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setConnectionMode("web")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  connectionMode === "web"
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                <Globe size={12} />
                <span>HTTP / SSE</span>
              </button>
              <button
                type="button"
                onClick={() => setConnectionMode("desktop")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  connectionMode === "desktop"
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                <Terminal size={12} />
                <span>Stdio CLI</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-[410px] max-h-[74vh] overflow-hidden">
          {/* Left Client Sidebar */}
          <div className="w-[196px] shrink-0 border-r border-[var(--line)] bg-[var(--surface-panel)]/35 p-2 flex flex-col gap-0.5 overflow-y-auto no-scrollbar">
            <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-3)]">
              Clients
            </div>
            {AGENTS.map((agent) => {
              const isActive = activeTab === "setup" && agent.id === selectedAgentId;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    setSelectedAgentId(agent.id);
                    setActiveTab("setup");
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[var(--surface-content)] text-[var(--text-1)] font-medium border border-[var(--line)] shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 ${isActive ? "text-[var(--accent)]" : "text-[var(--text-2)]"}`}>
                      {agent.icon}
                    </span>
                    <span className="truncate">{agent.name}</span>
                  </span>
                </button>
              );
            })}

            <div className="mt-auto pt-2 border-t border-[var(--line)]/70">
              <button
                type="button"
                onClick={() => setActiveTab((t) => (t === "tools" ? "setup" : "tools"))}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                  activeTab === "tools"
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] font-medium border border-[var(--line)] shadow-2xs"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Wrench size={14} className={activeTab === "tools" ? "text-[var(--accent)] shrink-0" : "shrink-0"} />
                  <span className="truncate">Tools & Spec</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--text-2)]">
                  {serverMeta.toolsCount}
                </span>
              </button>
            </div>
          </div>

          {/* Right Pane */}
          <div className="flex-1 p-5 overflow-y-auto no-scrollbar flex flex-col gap-4 select-text">
            {activeTab === "setup" ? (
              <>
                {/* Quick Endpoint Strip */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/50 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                      {connectionMode === "web" ? "Live Endpoints" : "Local Stdio Server"}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-3)]">
                      Protocol {serverMeta.protocolVersion}
                    </span>
                  </div>

                  {connectionMode === "web" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        { key: "http", label: "Streamable HTTP", url: httpEndpoint },
                        { key: "sse", label: "SSE Transport", url: sseEndpoint },
                      ].map((ep) => (
                        <div
                          key={ep.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] text-[var(--text-3)] font-medium">{ep.label}</div>
                            <div className="text-[11px] font-mono text-[var(--text-1)] truncate">
                              {ep.url}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(ep.key, ep.url)}
                            className="shrink-0 h-6 px-2 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] text-[10px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] flex items-center gap-1 cursor-pointer transition-colors"
                            title={`Copy ${ep.label}`}
                          >
                            {copiedKey === ep.key ? (
                              <>
                                <Check size={11} className="text-emerald-500" />
                                <span className="text-emerald-500">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={11} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-1)]">
                          Direct Node.js stdio bridge
                        </div>
                        <div className="text-[11px] text-[var(--text-2)] truncate">
                          Reads & writes workspace files in <code className="font-mono">canvastool-files/</code>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] font-mono text-[11px] text-[var(--text-2)] shrink-0">
                        mcp/server.mjs
                      </span>
                    </div>
                  )}
                </div>

                {/* Config Snippet */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text-1)]">
                      Configure {selectedAgent.target}
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-3)]">
                      {selectedAgent.configPath}
                    </span>
                  </div>

                  <div className="relative rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/70 p-3.5 font-mono text-[12px] leading-relaxed text-[var(--text-1)]">
                    <button
                      type="button"
                      onClick={() => copyText("config", configSnippet)}
                      className="absolute top-2.5 right-2.5 h-7 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5 text-[11px] font-sans font-medium"
                    >
                      {copiedKey === "config" ? (
                        <>
                          <Check size={12} className="text-emerald-500" />
                          <span className="text-emerald-500">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <pre className="overflow-x-auto pr-16 whitespace-pre">
                      <code>{configSnippet}</code>
                    </pre>
                  </div>

                  <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
                    {connectionMode === "web"
                      ? `Targets ${httpEndpoint} automatically and announces prompts + design rules during MCP initialize.`
                      : "Replace ${PROJECT_PATH} with the absolute path to this workspace folder."}
                  </p>
                </div>

                {/* Prompt & Latest v1.1.0 Spec */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/40 p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen size={14} className="text-emerald-500 shrink-0" />
                      <span className="text-xs font-semibold text-[var(--text-1)]">
                        Design Prompt &amp; Rules (<code className="font-mono text-[11px]">design_system_instructions</code>)
                      </span>
                    </div>
                    <a
                      href="/api/mcp?instructions=true"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-[var(--accent)] hover:underline flex items-center gap-1 font-medium shrink-0"
                    >
                      <span>View Markdown</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
                      Includes auto-layout flex/grid sizing, transparent nested layout containers, WCAG contrast rules, WebGL mesh shaders, gradients, and atomic <code className="font-mono">create_tree</code> workflows.
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyInstructions}
                      className="h-7 px-3 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors text-[11px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                    >
                      {copiedKey === "instructions" ? (
                        <>
                          <Check size={12} className="text-emerald-500" />
                          <span className="text-emerald-500">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy Rules</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              /* Tools & Capabilities Tab */
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-1)]">
                      Available MCP Tools &amp; Capabilities (v{serverMeta.version})
                    </h3>
                    <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                      Exposed via both <code className="font-mono">/api/mcp</code> (HTTP/SSE) and local <code className="font-mono">mcp/server.mjs</code> (stdio).
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[10px] font-mono text-[var(--text-2)]">
                    prompts/get: design_system_instructions
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {TOOL_GROUPS.map((grp) => {
                    const Icon = grp.icon;
                    return (
                      <div
                        key={grp.title}
                        className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/45 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-1)]">
                            <Icon size={13} className="text-[var(--accent)]" />
                            <span>{grp.title}</span>
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-3)] tabular-nums">
                            {grp.tools.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {grp.tools.map((name) => (
                            <code
                              key={name}
                              className="px-1.5 py-0.5 rounded-md border border-[var(--line)] bg-[var(--surface-content)] font-mono text-[10.5px] text-[var(--text-1)]"
                            >
                              {name}
                            </code>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/45 p-3 text-[11px] text-[var(--text-2)] leading-relaxed space-y-1">
                  <div className="font-semibold text-[var(--text-1)]">What&apos;s new in v1.1.0</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>
                      <strong className="text-[var(--text-1)]">Transparent nested containers:</strong> nested layout frames omit background fills automatically unless explicitly styled.
                    </li>
                    <li>
                      <strong className="text-[var(--text-1)]">MCP Instructions &amp; Prompts:</strong> served via <code className="font-mono">initialize.instructions</code>, <code className="font-mono">prompts/get</code>, and <code className="font-mono">/api/mcp?instructions=true</code>.
                    </li>
                    <li>
                      <strong className="text-[var(--text-1)]">Atomic UI trees &amp; shaders:</strong> build complete multi-section artboards via <code className="font-mono">create_tree</code>, <code className="font-mono">batch_update_nodes</code>, gradients, and WebGL mesh shaders.
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--surface-panel)]/40 flex items-center justify-between">
          <a
            href="https://modelcontextprotocol.io"
            target="_blank"
            rel="noreferrer"
            className="text-xs text-[var(--text-2)] hover:text-[var(--text-1)] flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>MCP Specification</span>
            <ExternalLink size={11} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-4 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:opacity-90 text-xs font-medium transition-opacity shadow-2xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
