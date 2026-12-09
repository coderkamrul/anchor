"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Code2, Copy, Download, X } from "lucide-react";
import { useEditorStore } from "@/lib/store";
import {
  nodeToHtmlDocument,
  nodeToReactJsx,
  nodeToReactTsx,
  nodeToTailwindHtml,
  slugify,
} from "@/lib/codegen";

const TABS = [
  { id: "html-css", label: "HTML + CSS" },
  { id: "tailwind", label: "HTML + Tailwind" },
  { id: "nextjs", label: "Next.js Component" },
];

function highlightLine(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith("<!--") || trimmed.startsWith("/*") || trimmed.startsWith("//")) {
    return <span className="text-zinc-500 italic">{line}</span>;
  }
  // Lightweight token highlighting for HTML/JSX tags, attributes, and strings
  const parts = [];
  const regex = /(<\/?[A-Za-z0-9-]+|\/?>|"[^"]*"|'[^']*'|\b(?:export|default|function|return|import|from|const|let|interface)\b)/g;
  let last = 0;
  let match;
  let key = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) {
      parts.push(<span key={key++}>{line.slice(last, match.index)}</span>);
    }
    const tok = match[0];
    let cls = "text-zinc-200";
    if (tok.startsWith("<") || tok === ">" || tok === "/>") {
      cls = "text-sky-400";
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      cls = "text-emerald-300";
    } else {
      cls = "text-violet-400";
    }
    parts.push(
      <span key={key++} className={cls}>
        {tok}
      </span>,
    );
    last = regex.lastIndex;
  }
  if (last < line.length) {
    parts.push(<span key={key++}>{line.slice(last)}</span>);
  }
  return parts.length ? parts : line;
}

export default function FrameCodeModal() {
  const codeModalFrameId = useEditorStore((s) => s.codeModalFrameId);
  const setCodeModalFrameId = useEditorStore((s) => s.setCodeModalFrameId);
  const doc = useEditorStore((s) => s.doc);

  const [activeTab, setActiveTab] = useState("html-css");
  const [nextTsx, setNextTsx] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!codeModalFrameId) return;
    const onKey = (e) => {
      if (e.key === "Escape") setCodeModalFrameId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [codeModalFrameId, setCodeModalFrameId]);

  const rootNode = codeModalFrameId ? doc?.nodes?.[codeModalFrameId] : null;

  const { codeText, fileExt } = useMemo(() => {
    if (!rootNode || !doc) {
      return { codeText: "", fileExt: "html" };
    }

    if (activeTab === "html-css") {
      return {
        codeText: nodeToHtmlDocument(rootNode, doc),
        fileExt: "html",
      };
    }

    if (activeTab === "tailwind") {
      return {
        codeText: nodeToTailwindHtml(rootNode, doc),
        fileExt: "html",
      };
    }

    const reactCode = nextTsx
      ? nodeToReactTsx(rootNode, doc)
      : nodeToReactJsx(rootNode, doc);
    return {
      codeText: reactCode,
      fileExt: nextTsx ? "tsx" : "jsx",
    };
  }, [rootNode, doc, activeTab, nextTsx]);

  const codeLines = useMemo(() => (codeText ? codeText.split("\n") : []), [codeText]);

  if (!codeModalFrameId || !rootNode) return null;

  const frameW = Math.max(1, Math.round(rootNode.size?.w?.px || rootNode.w || 480));
  const frameH = Math.max(1, Math.round(rootNode.size?.h?.px || rootNode.h || 320));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleDownload = () => {
    const filename = `${slugify(rootNode.name || "component")}.${fileExt}`;
    const blob = new Blob([codeText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6"
      onClick={() => setCodeModalFrameId(null)}
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label={`Code export for ${rootNode.name || "Frame"}`}
    >
      <div
        className="relative flex flex-col w-[94vw] max-w-[1260px] h-[88vh] max-h-[900px] rounded-2xl overflow-hidden bg-[#0E1014] border border-white/12 shadow-[0_32px_96px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Single-row Sleek Dark Header */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-6 py-3.5 border-b border-white/10 bg-[#151820]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#146EE6]/20 text-[#60A5FA] border border-[#146EE6]/30">
              <Code2 size={15} />
            </span>
            <div className="min-w-0 flex items-center gap-2.5">
              <h2 className="text-[14px] font-semibold text-white truncate">
                {rootNode.name || "Frame"}
              </h2>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white/8 text-zinc-400 shrink-0">
                {frameW} × {frameH}
              </span>
            </div>
          </div>

          {/* Format Tabs */}
          <div className="flex items-center rounded-xl border border-white/10 bg-[#0B0D11] p-1 text-[12px] shrink-0">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-[#146EE6] text-white shadow-xs"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {activeTab === "nextjs" && (
              <button
                type="button"
                onClick={() => setNextTsx((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border border-white/12 bg-white/5 text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                {nextTsx ? "TSX" : "JSX"}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12px] font-medium bg-[#146EE6] text-white hover:bg-[#115EC4] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? "Copied!" : "Copy code"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              title={`Download .${fileExt}`}
              className="p-2 rounded-lg border border-white/12 bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Download size={14} />
            </button>

            <button
              type="button"
              onClick={() => setCodeModalFrameId(null)}
              aria-label="Close code modal"
              className="p-2 rounded-lg border border-white/12 bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Subheader File Bar */}
        <div className="flex items-center justify-between px-6 py-2 border-b border-white/6 bg-[#101218] text-[11px] font-mono text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>
              {slugify(rootNode.name || "component")}.{fileExt}
            </span>
          </div>
          <span>{codeLines.length} lines · Ready to paste</span>
        </div>

        {/* Code Body with Line Numbers & Syntax Highlighting */}
        <div className="flex-1 min-h-0 overflow-auto bg-[#0A0C10] font-mono text-[12.5px] leading-[1.7] select-text">
          <div className="flex min-w-max py-4">
            <div
              aria-hidden="true"
              className="select-none text-right pr-4 pl-6 text-zinc-600 border-r border-white/6 shrink-0"
            >
              {codeLines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <pre className="pl-6 pr-8 text-[#E4E4E7] flex-1">
              <code>
                {codeLines.map((line, idx) => (
                  <div key={idx}>{highlightLine(line)}</div>
                ))}
              </code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
