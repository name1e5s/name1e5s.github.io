function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function pauseAllAudioPlayers(except?: HTMLAudioElement): void {
  document.querySelectorAll<HTMLAudioElement>("[data-audio-player] audio").forEach((audio) => {
    if (audio !== except && !audio.paused) {
      audio.pause();
    }
  });
}

export function initAudioPlayers(): void {
  document.querySelectorAll<HTMLElement>("[data-audio-player]").forEach((root) => {
    if (root.dataset.bound === "true") return;
    root.dataset.bound = "true";

    const audio = root.querySelector<HTMLAudioElement>("audio");
    const toggle = root.querySelector<HTMLButtonElement>(".audio-toggle");
    const seek = root.querySelector<HTMLInputElement>(".audio-seek");
    const timeEl = root.querySelector<HTMLElement>(".audio-time");
    const titleText = root.querySelector<HTMLElement>(".audio-title")?.textContent?.trim() || "audio";

    if (!audio || !toggle || !seek || !timeEl) return;

    let isSeeking = false;

    function syncPlayState(): void {
      if (!audio || !toggle) return;
      const playing = !audio.paused && !audio.ended;
      root.classList.toggle("is-playing", playing);
      toggle.setAttribute("aria-pressed", String(playing));
      toggle.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${titleText}`);
    }

    function syncProgress(): void {
      if (!audio || !seek || !timeEl) return;
      const duration = audio.duration;
      const current = audio.currentTime;
      const ratio = Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, current / duration)) : 0;

      if (!isSeeking) {
        seek.value = String(Math.round(ratio * 1000));
        seek.style.setProperty("--progress", `${(ratio * 100).toFixed(2)}%`);
      }

      timeEl.textContent = `${formatAudioTime(current)} / ${formatAudioTime(duration)}`;
    }

    toggle.addEventListener("click", () => {
      if (audio.paused) {
        pauseAllAudioPlayers(audio);
        void audio.play().catch((error) => {
          console.error("Failed to play audio:", error);
          syncPlayState();
        });
      } else {
        audio.pause();
      }
    });

    seek.addEventListener("input", () => {
      isSeeking = true;
      const ratio = Number(seek.value) / 1000;
      seek.style.setProperty("--progress", `${(ratio * 100).toFixed(2)}%`);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        timeEl.textContent = `${formatAudioTime(ratio * audio.duration)} / ${formatAudioTime(audio.duration)}`;
      }
    });

    seek.addEventListener("change", () => {
      const ratio = Number(seek.value) / 1000;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = ratio * audio.duration;
      }
      isSeeking = false;
      syncProgress();
    });

    audio.addEventListener("play", syncPlayState);
    audio.addEventListener("pause", syncPlayState);
    audio.addEventListener("ended", () => {
      syncPlayState();
      syncProgress();
    });
    audio.addEventListener("loadedmetadata", syncProgress);
    audio.addEventListener("durationchange", syncProgress);
    audio.addEventListener("timeupdate", syncProgress);

    syncPlayState();
    syncProgress();
  });
}
