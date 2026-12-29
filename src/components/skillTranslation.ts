import { invoke } from "@tauri-apps/api/core";
import type { Engine } from "../lib/translation";
import type { Element, Root } from "hast";

// Leave the Markdown tree intact. Only the empty translation slots are owned
// by the batch runner. Tight lists have no <p>, loose lists already have one.
export function readingSlots() {
  function visit(parent: Element | Root) {
    for (const child of parent.children) {
      if (child.type === "element" && child.tagName !== "pre") visit(child);
    }
    if (parent.type !== "element" || !/^(p|li|h[1-6]|td|th)$/.test(parent.tagName)) return;
    const boundary = parent.children.findIndex(child =>
      child.type === "element" && /^(p|ul|ol|pre|blockquote|table)$/.test(child.tagName)
    );
    if (boundary === 0) return;
    parent.children.splice(boundary < 0 ? parent.children.length : boundary, 0, {
      type: "element", tagName: "span", children: [],
      properties: { lang: "zh-Hans", dataReading: "", className: ["block", "text-accent-light", "font-normal", "leading-6"] },
    });
  }
  return (root: Root) => visit(root);
}

type Part = { literal?: string; source?: string };

function paragraph(slot: HTMLElement) {
  let text = "";
  const parts: Part[] = [];
  function literal(value: string) {
    if (text) {
      // Keep individual requests small, preferring sentence/word boundaries.
      while (text.length > 1200) {
        const head = text.slice(0, 1200);
        let end = head.lastIndexOf(" ") + 1;
        if (end < 600) end = /[\uD800-\uDBFF]$/.test(head) ? 1199 : 1200;
        parts.push({ source: text.slice(0, end) });
        text = text.slice(end);
      }
      parts.push({ source: text });
      text = "";
    }
    if (value) parts.push({ literal: value });
  }
  function read(node: Node) {
    if (node instanceof HTMLElement && node.matches("code,kbd,samp")) {
      literal(node.textContent ?? "");
    } else if (node.nodeType === Node.TEXT_NODE) {
      const chunks = (node.textContent ?? "").split(/(\[\[\d+\]\]|\b(?:sk-[a-z\d_-]{12,}|gh[pousr]_[a-z\d_]{16,}|[\w.+-]+@[\w.-]+\.\w+)\b|(?:https?:\/\/|(?:\b[\w.~-]+|\.{1,2}|~)?\/)[^\s,;!?]+|\b[\w.-]+\.(?:md|json|ya?ml|sh|ts|js|py)\b|--[\w-]+)/gi);
      chunks.forEach((chunk, i) => { if (i % 2) literal(chunk); else text += chunk; });
    } else if (node.nodeName === "BR") text += " ";
    else node.childNodes.forEach(read);
  }
  for (const node of slot.parentNode!.childNodes) {
    if (node === slot) break;
    read(node);
  }
  literal("");
  const prose = parts.map(part => part.source).join("");
  if (!/[a-z]{2}/i.test(prose) || /[\u3400-\u9fff]/.test(prose) ||
      /^\s*(?:\$ |(?:git|npm|pnpm|bun|uv|curl|sudo|bash|python3?|npx|cargo|docker)\s)/.test(prose)) return [];
  return parts.map(part => {
    if (!part.source || /[a-z]{2}/i.test(part.source)) return part;
    return { literal: part.source };
  });
}

// Preserve the context around inline code without sending the code itself.
function prepare(slot: HTMLElement, engine: Engine) {
  const parts = paragraph(slot);
  const literals: string[] = [];
  if (engine !== "apple" && parts.length > 1) {
    const line = parts.map(p => p.source ?? "[[" + (literals.push(p.literal ?? "") - 1) + "]]").join("");
    if (line.length <= 1200) return { slot, parts: [{ source: line } as Part], literals };
  }
  return { slot, parts, literals: [] as string[] };
}

export async function translate(root: HTMLElement, cache: Map<string, string>, signal: AbortSignal,
  engine: Engine, documentId: string, refresh: boolean) {
  const active = refresh ? new Map<string, string>() : cache;
  let failed = false;
  const slots = Array.from(root.querySelectorAll<HTMLElement>("[data-reading]"));
  for (let i = 0; i < slots.length && !signal.aborted; i += 12) {
    const rows = slots.slice(i, i + 12).filter(slot => refresh || !slot.textContent)
      .map(slot => prepare(slot, engine));
    const missing = new Set<string>();
    for (const { parts } of rows) {
      for (const { source } of parts) if (source && !active.has(source)) missing.add(source);
    }
    const pending = [...missing];
    for (let n = 0; n < pending.length; n += 16) {
      const texts = pending.slice(n, n + 16);
      const values = await invoke<(string | null)[]>("translate_skill", { texts, engine, document: documentId, refresh });
      if (signal.aborted) return;
      texts.forEach((key, index) => {
        const value = values[index];
        if (value?.trim()) { active.set(key, value); cache.set(key, value); }
        else failed = true;
      });
    }
    for (const { slot, parts, literals } of rows) {
      if (parts.some(p => p.source && !active.has(p.source))) continue;
      const line = parts.map(p => p.source ? active.get(p.source) : p.literal).join("");
      slot.textContent = line.replace(/\[\[(\d+)\]\]/g, (token, i) => literals[Number(i)] ?? token);
    }
    if (i + 12 < slots.length) await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (failed) throw "failed";
}
