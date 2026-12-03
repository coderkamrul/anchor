"use client";

import { useMemo, useState } from "react";
import {
  Download,
  HardDrive,
  History,
  Keyboard,
  Laptop,
  LayoutGrid,
  Palette,
  Search,
  Terminal,
  X,
} from "lucide-react";
import DashboardShell, {
  useDashboard,
} from "@/components/dashboard/DashboardShell";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

const TOPIC_CATEGORIES = [
  "All",
  "Layout",
  "Tokens",
  "History",
  "Assets",
  "Agents",
];

const TOPICS = [
  {
    id: "auto-layout",
    category: "Layout",
    title: "Auto Layout & Flexbox",
    summary:
      "Turn any frame or layer group into a responsive flex container with predictable padding, gap, and alignment.",
    keys: ["Shift", "A"],
    Icon: LayoutGrid,
    steps: [
      "Select a frame or multiple layers and press Shift+A or click Add flex in the Inspector.",
      "Switch between horizontal row and vertical column flow and tune gap on the 4px spacing scale.",
      "Set child dimensions to Fixed, Hug contents, or Fill container for responsive cards and toolbars.",
    ],
  },
  {
    id: "design-tokens",
    category: "Tokens",
    title: "Design Tokens & Variables",
    summary:
      "Bind shared color and typography variables across frames so theme updates propagate cleanly.",
    keys: ["Alt", "T"],
    Icon: Palette,
    steps: [
      "Open the Theme panel to define semantic surface, border, and ink color tokens.",
      "Use the variable picker on any Fill, Stroke, or Text style input to bind a token.",
      "Update a token value once to restyle every linked component across all document pages.",
    ],
  },
  {
    id: "version-history",
    category: "History",
    title: "Version History & Snapshots",
    summary:
      "Capture named checkpoints manually or rely on automatic milestones to compare and restore earlier states.",
    keys: ["Ctrl", "S"],
    Icon: History,
    steps: [
      "Press Ctrl+S / Cmd+S at any time to save an immediate snapshot to the History panel.",
      "Inspect timestamped milestones and restore a previous version without losing newer work.",
      "Free workspaces keep 10 versions per file; Pro workspaces retain up to 30 versions per file.",
    ],
  },
  {
    id: "r2-assets",
    category: "Assets",
    title: "Cloudflare R2 Assets & Export",
    summary:
      "Store uploaded imagery in Cloudflare R2 when configured and export frames to PNG, JSON, or clean CSS.",
    keys: ["Ctrl", "Shift", "E"],
    Icon: HardDrive,
    steps: [
      "Drag images onto the canvas or import files; R2 bindings offload binary media automatically.",
      "Export selected frames as scaled PNGs or copy production-ready Tailwind and React CSS snippets.",
      "Download full JSON document archives from any file menu for portable backup or re-import.",
    ],
  },
  {
    id: "mcp-agents",
    category: "Agents",
    title: "MCP Agent Integration",
    summary:
      "Connect Claude, Cursor, Antigravity, VS Code, or Codex to inspect and generate canvas nodes directly.",
    keys: ["SSE", "/api/mcp"],
    Icon: Terminal,
    steps: [
      "Use the hosted SSE endpoint at /api/mcp for browser-connected AI coding assistants.",
      "Run node mcp/server.mjs over stdio for local disk access to documents in canvastool-files.",
      "System instructions delivered on MCP initialize guide agents to emit clean flex layouts and tokens.",
    ],
  },
];

const SHORTCUT_CATEGORIES = ["All", "Tools", "Navigation", "Canvas & Arrange"];

const SHORTCUTS = [
  { action: "Move tool", category: "Tools", keys: ["V"] },
  { action: "Pan canvas", category: "Tools", keys: ["Space"] },
  { action: "Zoom tool", category: "Tools", keys: ["Z"] },
  { action: "Frame tool", category: "Tools", keys: ["F"] },
  { action: "Rectangle tool", category: "Tools", keys: ["R"] },
  { action: "Pen tool", category: "Tools", keys: ["P"] },
  { action: "Text tool", category: "Tools", keys: ["T"] },
  { action: "Measure distances", category: "Tools", keys: ["Alt"] },
  { action: "Comment tool", category: "Tools", keys: ["C"] },
  { action: "Eyedropper", category: "Tools", keys: ["I"] },
  { action: "Shader layer", category: "Tools", keys: ["S"] },
  { action: "Create AI image", category: "Tools", keys: ["Ctrl", "Shift", "I"] },
  { action: "Add SVG", category: "Tools", keys: ["Alt", "V"] },

  { action: "Go to dashboard", category: "Navigation", keys: ["Ctrl", "Shift", "D"] },
  { action: "Next page", category: "Navigation", keys: ["Page Down"] },
  { action: "Previous page", category: "Navigation", keys: ["Page Up"] },
  { action: "Zoom in", category: "Navigation", keys: ["Ctrl", "="] },
  { action: "Zoom out", category: "Navigation", keys: ["Ctrl", "-"] },
  { action: "Zoom to 100%", category: "Navigation", keys: ["Shift", "0"] },
  { action: "Zoom to fit", category: "Navigation", keys: ["Shift", "1"] },
  { action: "Zoom to selection", category: "Navigation", keys: ["Shift", "2"] },

  { action: "Save snapshot", category: "Canvas & Arrange", keys: ["Ctrl", "S"] },
  { action: "Undo", category: "Canvas & Arrange", keys: ["Ctrl", "Z"] },
  { action: "Redo", category: "Canvas & Arrange", keys: ["Ctrl", "Shift", "Z"] },
  { action: "Duplicate selection", category: "Canvas & Arrange", keys: ["Ctrl", "D"] },
  { action: "Delete selection", category: "Canvas & Arrange", keys: ["Del"] },
  { action: "Bring to front", category: "Canvas & Arrange", keys: ["]"] },
  { action: "Send to back", category: "Canvas & Arrange", keys: ["["] },
  { action: "Toggle pixel grid", category: "Canvas & Arrange", keys: ["Shift", "'"] },
  { action: "Toggle guides", category: "Canvas & Arrange", keys: ["Shift", "G"] },
  { action: "Hide interface", category: "Canvas & Arrange", keys: ["."] },
  { action: "Export selection", category: "Canvas & Arrange", keys: ["Ctrl", "Shift", "E"] },
  { action: "Copy as PNG", category: "Canvas & Arrange", keys: ["Ctrl", "Shift", "C"] },
  { action: "Copy as Tailwind", category: "Canvas & Arrange", keys: ["Alt", "T"] },
  { action: "Copy as React CSS", category: "Canvas & Arrange", keys: ["Alt", "R"] },
];

function KeycapGroup({ keys }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {keys.map((k, idx) => (
        <span key={`${k}-${idx}`} className="inline-flex items-center gap-1">
          {idx > 0 && (
            <span className="text-xs text-[#737373] dark:text-[#85858B]">+</span>
          )}
          <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-[4px] border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] px-2 font-mono text-xs font-medium text-[#171717] dark:text-[#EDEDED]">
            {k}
          </kbd>
        </span>
      ))}
    </span>
  );
}

function LearnContent() {
  const { showToast } = useDashboard();
  const [query, setQuery] = useState("");
  const [topicCategory, setTopicCategory] = useState("All");
  const [shortcutCategory, setShortcutCategory] = useState("All");

  const q = query.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    return TOPICS.filter((topic) => {
      if (topicCategory !== "All" && topic.category !== topicCategory) {
        return false;
      }
      if (!q) return true;
      return (
        topic.title.toLowerCase().includes(q) ||
        topic.summary.toLowerCase().includes(q) ||
        topic.category.toLowerCase().includes(q) ||
        topic.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [topicCategory, q]);

  const filteredShortcuts = useMemo(() => {
    return SHORTCUTS.filter((item) => {
      if (shortcutCategory !== "All" && item.category !== shortcutCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.action.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keys.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [shortcutCategory, q]);

  return (
    <div className="max-w-5xl space-y-8">
      {/* Search & Category Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex h-9 w-full sm:max-w-sm items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 focus-within:border-[#0D99FF] focus-within:ring-1 focus-within:ring-[#0D99FF]">
          <Search
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 text-[#737373] dark:text-[#85858B]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter topics and shortcuts"
            aria-label="Filter documentation topics and shortcuts"
            className="w-full min-w-0 bg-transparent text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="shrink-0 rounded p-0.5 text-[#737373] hover:text-[#171717] dark:text-[#85858B] dark:hover:text-[#EDEDED]"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter workflow topics"
          className="flex flex-wrap items-center gap-1"
        >
          {TOPIC_CATEGORIES.map((cat) => {
            const active = topicCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setTopicCategory(cat)}
                className={`h-8 rounded-lg border px-3 text-xs font-medium ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${
                  active
                    ? "border-[#0D99FF] bg-[#0D99FF]/10 text-[#0070C9] dark:text-[#0D99FF]"
                    : "border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Workflow Topic Cards */}
      <section aria-label="Workflow guides">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
            Core workflows
          </h2>
          <span className="text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
            {filteredTopics.length} {filteredTopics.length === 1 ? "guide" : "guides"}
          </span>
        </div>

        {filteredTopics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-6 py-12 text-center">
            <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
              No matching workflow guides
            </div>
            <p className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6]">
              Clear the search filter or choose All categories to view every topic.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredTopics.map(({ id, category, title, summary, keys, Icon, steps }) => (
              <article
                key={id}
                className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#232325] text-[#525252] dark:text-[#A1A1A6]">
                        <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-[14px] font-medium text-[#171717] dark:text-[#EDEDED]">
                          {title}
                        </h3>
                        <span className="text-xs text-[#525252] dark:text-[#A1A1A6]">
                          {category}
                        </span>
                      </div>
                    </div>
                    <KeycapGroup keys={keys} />
                  </div>

                  <p className="mt-3 text-[13px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                    {summary}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-[#E4E4E7] dark:border-[#27272A] pt-3">
                    {steps.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-[#525252] dark:text-[#A1A1A6]"
                      >
                        <span className="mt-0.5 font-mono text-xs text-[#737373] dark:text-[#85858B] tabular-nums">
                          {idx + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Keyboard Shortcuts Reference Table */}
      <section aria-label="Keyboard shortcuts">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[#525252] dark:text-[#A1A1A6]"
            />
            <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
              Keyboard shortcuts
            </h2>
            <span className="text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
              ({filteredShortcuts.length})
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter keyboard shortcuts by category"
            className="flex flex-wrap items-center gap-1"
          >
            {SHORTCUT_CATEGORIES.map((cat) => {
              const active = shortcutCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setShortcutCategory(cat)}
                  className={`h-8 rounded-lg border px-3 text-xs font-medium ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${
                    active
                      ? "border-[#171717] dark:border-[#EDEDED] bg-[#171717] dark:bg-[#EDEDED] text-white dark:text-[#141415]"
                      : "border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="h-9 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] text-xs font-medium text-[#525252] dark:text-[#A1A1A6]">
                <th className="px-4 font-medium">Action</th>
                <th className="px-4 font-medium">Group</th>
                <th className="px-4 font-medium text-right">Shortcut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {filteredShortcuts.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-4 py-10 text-center text-[13px] text-[#525252] dark:text-[#A1A1A6]"
                  >
                    No shortcuts match your filter
                  </td>
                </tr>
              ) : (
                filteredShortcuts.map((item) => (
                  <tr
                    key={`${item.category}-${item.action}`}
                    className={`h-11 hover:bg-[#FAFAFA] dark:hover:bg-[#19191B] ${TRANSITION_CLS}`}
                  >
                    <td className="px-4 py-2 font-medium text-[#171717] dark:text-[#EDEDED]">
                      {item.action}
                    </td>
                    <td className="px-4 py-2 text-xs text-[#525252] dark:text-[#A1A1A6]">
                      {item.category}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <KeycapGroup keys={item.keys} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Desktop App Download Section */}
      <section
        aria-label="Desktop app downloads"
        className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#0D99FF]">
              <Laptop size={16} strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
                Desktop app
              </h2>
              <p className="mt-1 text-[13px] text-[#525252] dark:text-[#A1A1A6]">
                Run Anchor natively with offline editing, local system font enumeration, and dedicated keyboard shortcuts.
              </p>
            </div>
          </div>
          <span className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#232325] px-2.5 py-1 font-mono text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
            v2.4
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] p-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                macOS Universal
              </div>
              <div className="mt-0.5 text-xs text-[#525252] dark:text-[#A1A1A6]">
                Apple Silicon & Intel (.dmg)
              </div>
            </div>
            <button
              type="button"
              onClick={() => showToast("Preparing Anchor for macOS (Universal)")}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-3 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] focus-visible:outline-offset-2`}
            >
              <Download size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Download</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] p-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                Windows x64
              </div>
              <div className="mt-0.5 text-xs text-[#525252] dark:text-[#A1A1A6]">
                64-bit desktop installer (.exe)
              </div>
            </div>
            <button
              type="button"
              onClick={() => showToast("Preparing Anchor for Windows (x64)")}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#EAEAEA] dark:hover:bg-[#232325] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] focus-visible:outline-offset-2`}
            >
              <Download size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LearnPage() {
  return (
    <DashboardShell
      title="Learn"
      subtitle="Workflow guides, keyboard shortcuts, and desktop downloads for Anchor"
    >
      <LearnContent />
    </DashboardShell>
  );
}
