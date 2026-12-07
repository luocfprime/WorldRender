(() => {
  "use strict";

  const IDLE_MS = 2200;
  const toSeconds = (v) => (typeof v === "number" ? v : String(v).split(":").reduce((acc, part) => acc * 60 + Number(part), 0));
  const clock = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const svg = (body, attrs) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${body}</svg>`;
  const FILL = 'fill="currentColor"';
  const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  const ICON = {
    play: svg('<path d="M8 5.6v12.8a.6.6 0 0 0 .9.5l10.2-6.4a.6.6 0 0 0 0-1L8.9 5.1a.6.6 0 0 0-.9.5Z"/>', FILL),
    pause: svg('<rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/>', FILL),
    sound: svg('<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/>', STROKE),
    muted: svg('<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="m15.5 9.5 5 5m0-5-5 5"/>', STROKE),
    expand: svg('<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>', STROKE),
    shrink: svg('<path d="M9 4.5V9H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5"/>', STROKE),
    list: svg('<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.75" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="4.75" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.75" cy="17" r="1" fill="currentColor" stroke="none"/>', STROKE),
  };

  function build(host, config) {
    let duration = config.video.duration;
    const chapters = config.chapters.map((c) => ({ ...c, start: toSeconds(c.start) })).sort((a, b) => a.start - b.start);
    const endOf = (i) => (i + 1 < chapters.length ? chapters[i + 1].start : duration);
    const num = (i) => String(i + 1).padStart(2, "0");

    host.classList.add("tz");
    host.innerHTML = `
      <video preload="metadata" playsinline poster="${config.video.poster || ""}" src="${config.video.src}"></video>
      <button class="tz-cover" type="button" aria-label="Play video (${clock(duration)})">
        <span class="tz-cover-ring"><svg viewBox="0 0 20 23" aria-hidden="true"><path d="M2.6 2.4 18 11.5 2.6 20.6Z" fill="currentColor" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg></span>
      </button>
      <span class="tz-flash" aria-hidden="true"></span>
      <div class="tz-ui">
        <div class="tz-track" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0">
          ${chapters.map(() => '<span class="tz-seg"><i></i></span>').join("")}
          <span class="tz-head"></span>
          <span class="tz-tip" hidden></span>
        </div>
        <div class="tz-row">
          <button class="tz-btn tz-play" type="button" aria-label="Play">${ICON.play}</button>
          <span class="tz-time"><b>0:00</b><span> / ${clock(duration)}</span></span>
          <button class="tz-chapter-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Chapters">
            ${ICON.list}<span class="tz-chapter-now"></span>
          </button>
          <button class="tz-btn tz-mute" type="button" aria-label="Mute">${ICON.sound}</button>
          <button class="tz-btn tz-full" type="button" aria-label="Full screen">${ICON.expand}</button>
        </div>
        <div class="tz-menu" role="menu" aria-label="Chapters">
          ${chapters.map((c, i) => `
            <button class="tz-item" type="button" role="menuitemradio" aria-checked="false" tabindex="-1" data-i="${i}">
              <span class="tz-item-num">${num(i)}</span><span class="tz-item-title">${c.title}</span><span class="tz-item-at">${clock(c.start)}</span>
            </button>`).join("")}
        </div>
      </div>`;

    const $ = (s) => host.querySelector(s);
    const video = $("video"), track = $(".tz-track"), tip = $(".tz-tip"), head = $(".tz-head");
    const playBtn = $(".tz-play"), muteBtn = $(".tz-mute"), fullBtn = $(".tz-full"), flash = $(".tz-flash");
    const timeNow = $(".tz-time b"), timeAll = $(".tz-time span");
    const chapterBtn = $(".tz-chapter-btn"), chapterNow = $(".tz-chapter-now"), menu = $(".tz-menu");
    const segs = [...host.querySelectorAll(".tz-seg")];
    const items = [...host.querySelectorAll(".tz-item")];
    let current = -1, scrubbing = false, frame = 0, idleTimer = 0;
    const menuOpen = () => host.classList.contains("is-menu");

    const chapterAt = (t) => {
      let i = 0;
      while (i + 1 < chapters.length && t >= chapters[i + 1].start - 0.05) i++;
      return i;
    };
    const layout = () => {
      segs.forEach((s, i) => (s.style.flexGrow = endOf(i) - chapters[i].start));
      timeAll.textContent = ` / ${clock(duration)}`;
      track.setAttribute("aria-valuemax", Math.round(duration));
    };

    const render = () => {
      const t = video.currentTime, i = chapterAt(t);
      segs.forEach((s, k) => {
        const p = (t - chapters[k].start) / (endOf(k) - chapters[k].start);
        s.firstChild.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
      });
      head.style.left = `${(t / duration) * 100}%`;
      timeNow.textContent = clock(t);
      track.setAttribute("aria-valuenow", Math.round(t));
      track.setAttribute("aria-valuetext", `${clock(t)}, ${chapters[i].title}`);
      if (i === current) return;
      items[current]?.setAttribute("aria-checked", "false");
      items[i].setAttribute("aria-checked", "true");
      chapterNow.textContent = chapters[i].title;
      current = i;
    };
    const loop = () => {
      render();
      frame = video.paused ? 0 : requestAnimationFrame(loop);
    };

    // ---- controls fade in on movement, out after a quiet moment while playing ----
    const wake = () => {
      host.classList.add("is-awake");
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => !scrubbing && !menuOpen() && host.classList.remove("is-awake"), IDLE_MS);
    };
    const sleep = () => {
      if (scrubbing || menuOpen()) return;
      clearTimeout(idleTimer);
      host.classList.remove("is-awake");
    };
    host.addEventListener("pointermove", (e) => e.pointerType === "mouse" && wake());
    host.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && sleep());
    host.addEventListener("focusin", wake);

    const setMenu = (open) => {
      host.classList.toggle("is-menu", open);
      chapterBtn.setAttribute("aria-expanded", open);
      items.forEach((it) => (it.tabIndex = open ? 0 : -1));
      if (open) items[current].focus({ preventScroll: true });
      wake();
    };

    const pulse = (icon) => {
      flash.innerHTML = icon;
      flash.classList.remove("is-on");
      void flash.offsetWidth;
      flash.classList.add("is-on");
    };
    const seek = (t, play) => {
      video.currentTime = Math.min(Math.max(0, t), duration - 0.05);
      host.classList.add("is-started");
      if (play) video.play();
      render();
    };
    const toggle = () => (video.paused || video.ended ? video.play() : video.pause());

    // ---- progress bar: chapter tooltip on hover, pointer scrubbing ----
    const timeFromEvent = (e) => {
      const r = track.getBoundingClientRect();
      return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration;
    };
    const showTip = (e) => {
      const t = timeFromEvent(e), i = chapterAt(t), r = track.getBoundingClientRect();
      tip.innerHTML = `<b>${chapters[i].title}</b><span>${clock(t)}</span>`;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(r.width - half, Math.max(half, e.clientX - r.left))}px`;
      segs.forEach((s, k) => s.classList.toggle("is-hover", k === i));
    };
    const hideTip = () => {
      tip.hidden = true;
      segs.forEach((s) => s.classList.remove("is-hover"));
    };
    track.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" || scrubbing) showTip(e);
      if (scrubbing) seek(timeFromEvent(e));
    });
    track.addEventListener("pointerleave", () => !scrubbing && hideTip());
    track.addEventListener("pointerdown", (e) => {
      scrubbing = true;
      track.setPointerCapture(e.pointerId);
      host.classList.add("is-scrubbing");
      seek(timeFromEvent(e));
      showTip(e);
    });
    const endScrub = (e) => {
      if (!scrubbing) return;
      scrubbing = false;
      host.classList.remove("is-scrubbing");
      if (e.pointerType !== "mouse") hideTip();
      wake();
    };
    track.addEventListener("pointerup", endScrub);
    track.addEventListener("pointercancel", endScrub);
    track.addEventListener("keydown", (e) => {
      const t = video.currentTime, i = chapterAt(t);
      const to = {
        ArrowLeft: t - 5, ArrowRight: t + 5, Home: 0, End: duration,
        PageUp: chapters[Math.max(0, t - chapters[i].start > 2 ? i : i - 1)].start,
        PageDown: chapters[Math.min(chapters.length - 1, i + 1)].start,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      seek(to);
    });

    // ---- chapter menu ----
    chapterBtn.addEventListener("click", () => setMenu(!menuOpen()));
    items.forEach((it) => it.addEventListener("click", () => {
      seek(chapters[it.dataset.i].start, true);
      setMenu(false);
      chapterBtn.focus({ preventScroll: true });
    }));
    menu.addEventListener("keydown", (e) => {
      const k = items.indexOf(document.activeElement);
      const to = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: items.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      items[(to + items.length) % items.length].focus();
    });
    document.addEventListener("pointerdown", (e) => {
      if (menuOpen() && !e.target.closest(".tz-menu, .tz-chapter-btn")) setMenu(false);
    });

    // ---- buttons, stage, keyboard ----
    $(".tz-cover").addEventListener("click", () => video.play());
    video.addEventListener("click", (e) => {
      // On touch the first tap only reveals the controls.
      if (e.pointerType === "touch" && !host.classList.contains("is-awake")) return wake();
      toggle();
      pulse(video.paused ? ICON.pause : ICON.play);
      wake();
    });
    playBtn.addEventListener("click", toggle);
    muteBtn.addEventListener("click", () => (video.muted = !video.muted));
    const isFull = () => document.fullscreenElement === host;
    fullBtn.addEventListener("click", () => {
      if (isFull()) document.exitFullscreen();
      else if (host.requestFullscreen) host.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    });
    document.addEventListener("fullscreenchange", () => {
      fullBtn.innerHTML = isFull() ? ICON.shrink : ICON.expand;
      fullBtn.setAttribute("aria-label", isFull() ? "Exit full screen" : "Full screen");
    });
    host.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menuOpen()) {
        setMenu(false);
        chapterBtn.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;
      const action = { " ": toggle, k: toggle, m: () => muteBtn.click(), f: () => fullBtn.click() }[e.key];
      if (!action) return;
      e.preventDefault();
      action();
      wake();
    });

    // ---- video state ----
    const sync = () => {
      const playing = !video.paused && !video.ended;
      host.classList.toggle("is-playing", playing);
      playBtn.innerHTML = playing ? ICON.pause : ICON.play;
      playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    };
    video.addEventListener("play", () => {
      host.classList.add("is-started");
      sync();
      cancelAnimationFrame(frame);
      loop();
    });
    video.addEventListener("pause", sync);
    video.addEventListener("ended", sync);
    video.addEventListener("seeked", render);
    video.addEventListener("volumechange", () => {
      muteBtn.innerHTML = video.muted ? ICON.muted : ICON.sound;
      muteBtn.setAttribute("aria-label", video.muted ? "Unmute" : "Mute");
    });
    video.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(video.duration)) duration = video.duration;
      layout();
      render();
    });

    layout();
    render();

    // index.html#video=<chapter id> opens the player at that chapter.
    const m = location.hash.match(/^#video=([\w-]+)$/);
    const target = m ? chapters.findIndex((c) => c.id === m[1]) : -1;
    if (target >= 0) {
      seek(chapters[target].start);
      host.scrollIntoView({ block: "center" });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const host = document.querySelector("[data-teaser-player]");
    if (host && window.WORLDRENDER_TEASER) build(host, window.WORLDRENDER_TEASER);
  });
})();
