import { initAudioPlayers, pauseAllAudioPlayers } from "./audio-player";
import { setupMermaid } from "./mermaid";
import { setupWaterEffects } from "./water-effect";

type Theme = "system" | "light" | "dark";

function getStoredTheme(): Theme {
  const value = localStorage.getItem("theme");
  if (value === "light" || value === "dark") return value;
  return "system";
}

function applyTheme(theme: Theme): void {
  if (theme === "system") {
    localStorage.removeItem("theme");
  } else {
    localStorage.setItem("theme", theme);
  }
  document.documentElement.setAttribute("data-theme", theme);
}

function showFlashNotification(message: string): void {
  const notification = document.createElement("div");
  notification.className = "flash-notification";
  notification.textContent = message;
  document.body.appendChild(notification);

  requestAnimationFrame(() => {
    notification.style.opacity = "1";
  });

  window.setTimeout(() => {
    notification.style.opacity = "0";
    window.setTimeout(() => {
      notification.remove();
    }, 200);
  }, 1500);
}

async function copyCurrentMarkdown(): Promise<void> {
  const copyLink = document.getElementById("copy-markdown");
  if (!(copyLink instanceof HTMLAnchorElement)) return;

  try {
    const response = await fetch(copyLink.href);
    const markdown = await response.text();
    await navigator.clipboard.writeText(markdown);
    showFlashNotification("page copied as markdown to clipboard");
  } catch (error) {
    console.error("Failed to copy markdown:", error);
    alert("Failed to copy markdown to clipboard");
  }
}

function initThemeSelector(): void {
  const selector = document.querySelector(".theme-selector");
  selector?.removeAttribute("hidden");

  const current = getStoredTheme();
  document.querySelectorAll<HTMLInputElement>('input[name="theme"]').forEach((input) => {
    input.checked = input.value === current;
    if (input.dataset.bound === "true") return;
    input.dataset.bound = "true";
    input.addEventListener("change", () => {
      if (input.checked && (input.value === "system" || input.value === "light" || input.value === "dark")) {
        applyTheme(input.value);
      }
    });
  });
}

function initDateWarning(): void {
  const dateEl = document.querySelector<HTMLElement>("p.date[data-date]");
  if (!dateEl || dateEl.querySelector(".date-warning")) return;

  const pubDate = new Date(dateEl.dataset.date || "");
  if (Number.isNaN(pubDate.getTime())) return;

  const dayDiff = Math.floor((Date.now() - pubDate.getTime()) / (1000 * 60 * 60 * 24));
  const yearDiff = Math.floor(dayDiff / 365);

  if (dayDiff >= 365 * 2) {
    const warning = document.createElement("span");
    warning.className = "date-warning";
    warning.textContent = `this article is ${yearDiff} year${yearDiff !== 1 ? "s" : ""} old.`;
    dateEl.appendChild(document.createTextNode(" — "));
    dateEl.appendChild(warning);
  }
}

function initCopyMarkdownButton(): void {
  const copyLink = document.getElementById("copy-markdown");
  if (!(copyLink instanceof HTMLAnchorElement) || copyLink.dataset.bound === "true") return;

  copyLink.dataset.bound = "true";
  copyLink.addEventListener("click", (event) => {
    event.preventDefault();
    void copyCurrentMarkdown();
  });
}

function initTagTooltips(): void {
  document.querySelectorAll<HTMLElement>(".tag-link[data-count]").forEach((link) => {
    if (link.querySelector(".tag-tooltip")) return;
    const count = link.getAttribute("data-count");
    const tooltip = document.createElement("div");
    tooltip.className = "tag-tooltip";
    tooltip.textContent = count === "1" ? "1 article" : `${count} articles`;
    link.appendChild(tooltip);
  });
}

function initTagSortControls(): void {
  const entriesList = document.getElementById("tag-entries");
  if (!entriesList) return;

  const sortControls = document.querySelectorAll<HTMLInputElement>('input[name="sort"]');
  const storageKey = "tag-sort-preference";

  function sortEntries(sortBy: string): void {
    if (!entriesList) return;
    const entries = Array.from(entriesList.children) as HTMLElement[];

    entries.sort((a, b) => {
      if (sortBy === "title") {
        const idxA = Number.parseInt(a.dataset.idx || "0", 10);
        const idxB = Number.parseInt(b.dataset.idx || "0", 10);
        return idxA - idxB;
      }
      if (sortBy === "date") {
        const dateA = a.dataset.date || "";
        const dateB = b.dataset.date || "";
        return dateB.localeCompare(dateA);
      }
      return 0;
    });

    entries.forEach((entry) => entriesList.appendChild(entry));
  }

  const savedSort = localStorage.getItem(storageKey);
  if (savedSort === "title" || savedSort === "date") {
    const savedControl = document.querySelector<HTMLInputElement>(`input[name="sort"][value="${savedSort}"]`);
    if (savedControl) {
      sortControls.forEach((control) => {
        control.checked = false;
      });
      savedControl.checked = true;
      sortEntries(savedSort);
    }
  }

  sortControls.forEach((control) => {
    if (control.dataset.bound === "true") return;
    control.dataset.bound = "true";
    control.addEventListener("change", () => {
      if (control.checked) {
        localStorage.setItem(storageKey, control.value);
        sortEntries(control.value);
      }
    });
  });
}

let globalHooksBound = false;

function bindGlobalHooks(): void {
  if (globalHooksBound) return;
  globalHooksBound = true;

  // Keep persisted theme across Astro ClientRouter swaps with zero flash, and pause active audio
  document.addEventListener("astro:before-swap", (event) => {
    pauseAllAudioPlayers();
    const swapEvent = event as Event & { newDocument?: Document };
    swapEvent.newDocument?.documentElement.setAttribute("data-theme", getStoredTheme());
  });

  document.addEventListener("astro:after-swap", () => {
    applyTheme(getStoredTheme());
  });

  // Single document-level Cmd/Ctrl+C shortcut when viewing a post with #copy-markdown
  document.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "c") return;
    if (!document.getElementById("copy-markdown")) return;
    const selection = window.getSelection();
    if (!selection || selection.toString().length === 0) {
      event.preventDefault();
      void copyCurrentMarkdown();
    }
  });
}

function initPage(): void {
  bindGlobalHooks();
  applyTheme(getStoredTheme());
  setupWaterEffects();
  initThemeSelector();
  initDateWarning();
  initCopyMarkdownButton();
  initTagTooltips();
  initTagSortControls();
  initAudioPlayers();
  setupMermaid();
  window.setTimeout(() => {
    document.documentElement.removeAttribute("data-initial-load");
  }, 0);
}

document.addEventListener("astro:page-load", initPage);
