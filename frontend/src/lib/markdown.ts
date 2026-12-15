import DOMPurify from "dompurify";
import { marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

let turndownInstance: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (turndownInstance) return turndownInstance;

  const service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
  });

  service.use(gfm);

  // Preserve TipTap underline tags cleanly
  service.addRule("underline", {
    filter: ["u"],
    replacement: (content) => `<u>${content}</u>`,
  });

  // Convert TipTap taskList items into GFM checklists
  service.addRule("tiptapTaskItem", {
    filter: (node) =>
      node.nodeName === "LI" && node.getAttribute("data-type") === "taskItem",
    replacement: (content, node) => {
      const el = node as HTMLElement;
      const checked = el.getAttribute("data-checked") === "true";
      const cleaned = content.replace(/^\n+|\n+$/g, "").replace(/\n/g, "\n  ");
      return `- [${checked ? "x" : " "}] ${cleaned}\n`;
    },
  });

  turndownInstance = service;
  return service;
}

export function htmlToMarkdown(html: string): string {
  if (!html || html === "<p></p>") return "";
  return getTurndown().turndown(html).trim();
}

export function markdownToSafeHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) return "<p></p>";
  const rawHtml = marked.parse(markdown, {
    gfm: true,
    breaks: false,
    async: false,
  }) as string;

  if (typeof window === "undefined") {
    return rawHtml;
  }

  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ["u", "input"],
    ADD_ATTR: ["type", "checked", "data-type", "data-checked"],
  });

  // Convert GFM checkbox lists into TipTap TaskList / TaskItem DOM structure
  const container = document.createElement("div");
  container.innerHTML = sanitized;

  container.querySelectorAll("ul").forEach((ul) => {
    const items = Array.from(ul.children).filter((el) => el.tagName === "LI");
    const hasCheckbox = items.some((li) => li.querySelector('input[type="checkbox"]'));
    if (!hasCheckbox) return;

    ul.setAttribute("data-type", "taskList");
    items.forEach((li) => {
      const checkbox = li.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
      if (!checkbox) return;
      const isChecked = checkbox.hasAttribute("checked") || checkbox.checked;
      checkbox.remove();
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", isChecked ? "true" : "false");
    });
  });

  return container.innerHTML;
}
