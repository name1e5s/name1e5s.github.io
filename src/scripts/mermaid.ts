const MERMAID_SOURCE_ATTR = "data-mermaid-source";

function getMermaidTheme(): "dark" | "default" {
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme === "dark") return "dark";
  if (theme === "light") return "default";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "default";
}

function prepareMermaidBlocks(root: ParentNode = document): void {
  root.querySelectorAll("pre > code.language-mermaid").forEach((code) => {
    const pre = code.parentElement;
    if (!pre || pre.classList.contains("mermaid")) return;

    const source = code.textContent || "";
    pre.className = "mermaid";
    pre.removeAttribute("style");
    pre.setAttribute(MERMAID_SOURCE_ATTR, source);
    pre.textContent = source;
  });
}

function resetMermaidBlocks(root: ParentNode = document): void {
  root.querySelectorAll(`pre.mermaid[${MERMAID_SOURCE_ATTR}]`).forEach((pre) => {
    pre.textContent = pre.getAttribute(MERMAID_SOURCE_ATTR) || "";
    pre.removeAttribute("data-processed");
    pre.removeAttribute("id");
  });
}

let mermaidModulePromise: Promise<typeof import("mermaid")> | undefined;
let mermaidRenderPromise: Promise<void> = Promise.resolve();
let listenersRegistered = false;

async function renderMermaid(root: ParentNode = document, { force = false } = {}): Promise<void> {
  prepareMermaidBlocks(root);

  if (force) {
    resetMermaidBlocks(document);
  }

  const diagrams = Array.from(document.querySelectorAll<HTMLElement>("pre.mermaid")).filter(
    (diagram) => !diagram.hasAttribute("data-processed"),
  );
  if (diagrams.length === 0) return;

  mermaidModulePromise ??= import("mermaid");
  const { default: mermaid } = await mermaidModulePromise;
  const fontFamily = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-family-sans")
    .trim();

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: getMermaidTheme(),
    fontFamily,
  });

  await mermaid.run({ nodes: diagrams });
}

export function scheduleMermaidRender(root: ParentNode = document, options: { force?: boolean } = {}): void {
  mermaidRenderPromise = mermaidRenderPromise
    .catch(() => {})
    .then(() => renderMermaid(root, options))
    .catch((error) => {
      console.error("Failed to render Mermaid diagrams:", error);
    });
}

export function setupMermaid(): void {
  if (!listenersRegistered) {
    listenersRegistered = true;

    new MutationObserver(() => {
      scheduleMermaidRender(document, { force: true });
    }).observe(document.documentElement, {
      attributeFilter: ["data-theme"],
      attributes: true,
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (document.documentElement.getAttribute("data-theme") === "system") {
        scheduleMermaidRender(document, { force: true });
      }
    });
  }

  scheduleMermaidRender();
}
