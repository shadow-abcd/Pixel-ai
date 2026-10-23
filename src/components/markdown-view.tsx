import { Fragment } from "react";

function escapeText(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

function inlineMarkdown(value: string) {
  let html = escapeText(value);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return html;
}

export function MarkdownView({ source }: { source: string }) {
  const lines = source.replace(/\r/g, "").split("\n");
  const nodes: Array<{ type: string; value: string; level?: number }> = [];
  let code = "";
  let inCode = false;
  let list: string[] = [];
  const flushList = () => { if (list.length) { nodes.push({ type: "list", value: list.join("\n") }); list = []; } };
  for (const line of lines) {
    if (line.startsWith("```")) {
      flushList();
      if (inCode) { nodes.push({ type: "code", value: code.trimEnd() }); code = ""; inCode = false; }
      else inCode = true;
      continue;
    }
    if (inCode) { code += `${line}\n`; continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) { flushList(); nodes.push({ type: "heading", value: heading[2], level: heading[1].length }); continue; }
    const item = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (item) { list.push(item[1]); continue; }
    flushList();
    if (!line.trim()) { nodes.push({ type: "space", value: "" }); continue; }
    nodes.push({ type: "paragraph", value: line });
  }
  flushList();
  if (inCode) nodes.push({ type: "code", value: code.trimEnd() });
  return <div className="markdown-content">{nodes.map((node, index) => {
    if (node.type === "space") return <Fragment key={`space-${index}`} />;
    if (node.type === "code") return <pre key={`code-${index}`}><code>{node.value}</code></pre>;
    if (node.type === "heading") return node.level === 1 ? <h1 key={`h-${index}`} dangerouslySetInnerHTML={{ __html: inlineMarkdown(node.value) }} /> : node.level === 2 ? <h2 key={`h-${index}`} dangerouslySetInnerHTML={{ __html: inlineMarkdown(node.value) }} /> : <h3 key={`h-${index}`} dangerouslySetInnerHTML={{ __html: inlineMarkdown(node.value) }} />;
    if (node.type === "list") return <ul key={`ul-${index}`}>{node.value.split("\n").map((item, itemIndex) => <li key={itemIndex} dangerouslySetInnerHTML={{ __html: inlineMarkdown(item) }} />)}</ul>;
    return <p key={`p-${index}`} dangerouslySetInnerHTML={{ __html: inlineMarkdown(node.value) }} />;
  })}</div>;
}
