(() => {
  // Frames at 24 fps: `seen` is the retrieved history frame, `back` the sampled revisit frame.
  // Boxes are [x, y, w, h] of each close-up within its full frame and `pair` the landmark in
  // the seen and return close-ups, both normalized and measured by template and SIFT matching.
  const scenes = [
    {id: "covered-market", title: "Covered Market", seen: 108, back: 399, length: 443,
      seenBox: [.4286, .1042, .5714, .875], backBox: [.753, .2578, .247, .651], pair: [[.813, .484], [.414, .361]], fit: "50% 38%",
      note: ["the turquoise jar and the red-banded bottle return", "plain brown jars stand in their place"]},
    {id: "windbell-court", title: "Windbell Court", seen: 108, back: 508, length: 509,
      seenBox: [.0193, .0156, .9717, .9714], backBox: [.0015, .151, .7292, .849], pair: [[.433, .621], [.544, .554]],
      note: ["the jar keeps its blue zigzag and white dots", "it comes back plain orange"]},
    {id: "pink-rooftop-court", title: "Pink Rooftop Court", seen: 96, back: 622, length: 626,
      seenBox: [.0119, .0182, .9717, .9714], backBox: [0, .0885, .9048, .9115], pair: [[.428, .627], [.337, .651]],
      note: ["the pads stay red on the turquoise cart", "they turn beige"]},
    {id: "woodworking-studio", title: "Woodworking Studio", seen: 84, back: 538, length: 542,
      seenBox: [.0134, .0208, .9717, .9714], backBox: [.2232, .0026, .7768, .8776], pair: [[.509, .458], [.454, .52]],
      note: ["both clamps keep their orange frames", "the frames turn black"]},
    {id: "pocket-garden", title: "Enclosed Courtyard", seen: 84, back: 521, length: 575,
      seenBox: [.3036, 0, .6964, 1], backBox: [.5491, .3698, .4509, .6302], pair: [[.668, .809], [.19, .379]],
      note: ["the basin keeps its dark blue glaze and yellow triangles", "it becomes plain stone"]},
    {id: "snow-cable-terminal", title: "Snow Cable Terminal", seen: 108, back: 688, length: 713,
      seenBox: [.0923, 0, .7842, .9974], backBox: [.2426, 0, .494, .8333], pair: [[.528, .483], [.542, .577]],
      note: ["the winch stays blue with its white stripes", "it turns brown"]},
    {id: "apartment-laundry", title: "Apartment Laundry", seen: 120, back: 467, length: 472,
      seenBox: [.2143, .237, .5179, .75], backBox: [.2426, .3333, .4836, .5391], pair: [[.613, .394], [.555, .378]],
      note: ["the shorter basket keeps its red band", "the band disappears"]},
    {id: "rain-stair-lane", title: "Rainy Stair Lane", seen: 108, back: 607, length: 629,
      seenBox: [.2336, .4427, .5179, .5573], backBox: [.2336, .4427, .5179, .5573], pair: [[.569, .77], [.624, .694]],
      note: ["the pails keep their coral rims and diamonds", "they turn plain terracotta"]},
  ];
  const fps = 24;
  const panels = ["without", "with"];
  const fastest = 2.5;
  const svgNS = "http://www.w3.org/2000/svg";

  const host = document.getElementById("memory");
  const $ = selector => host.querySelector(selector);
  const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const shape = (tag, attrs) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const stage = $(".memory-stage");
  const video = stage.querySelector("video");
  const poster = $(".memory-poster");
  const flash = $(".memory-flash");
  const rateLabels = [...host.querySelectorAll(".memory-rate b")];
  const boxes = [...stage.querySelectorAll(".memory-box")];
  const pen = $(".memory-proxy").getContext("2d");
  const links = $(".memory-links");
  const note = $(".memory-note");
  const cells = Object.fromEntries([...host.querySelectorAll(".memory-cell")].map(cell => [cell.dataset.cell, cell]));
  // Verdict tags under the landmark in each return close-up, placed by drawLinks.
  const tags = {
    without: make("b", {className: "memory-tag", textContent: "Inconsistent!"}),
    with: make("b", {className: "memory-tag", textContent: "Consistent!"}),
  };
  for (const panel of ["without", "with"]) {
    tags[panel].dataset.verdict = panel === "with" ? "ok" : "bad";
    tags[panel].setAttribute("aria-hidden", "true");
    cells[panel].append(tags[panel]);
  }
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const decimals = new Intl.NumberFormat("en", {minimumFractionDigits: 2, maximumFractionDigits: 2, roundingMode: "halfEven"});
  const seconds = frame => `${decimals.format(frame / fps)} s`;
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const clamp01 = value => Math.min(1, Math.max(0, value));
  const smooth = value => value * value * (3 - 2 * value);

  // Transport, built from the page's shared player, speed and checkbox classes.
  const playButton = make("button", {type: "button", className: "play"});
  playButton.setAttribute("aria-label", "Play or pause");
  const fill = make("div", {className: "fill"});
  const scrub = make("div", {className: "scrub", tabIndex: 0});
  scrub.setAttribute("role", "slider");
  scrub.setAttribute("aria-label", "Seek");
  const time = make("span", {className: "time", textContent: "0:00"});
  const ticks = {seen: make("button", {type: "button", className: "tick"}), back: make("button", {type: "button", className: "tick"})};
  ticks.back.dataset.kind = "return";
  scrub.append(fill, ticks.seen, ticks.back);
  const speeds = make("div", {className: "pipeline-speeds"});
  speeds.setAttribute("role", "group");
  speeds.setAttribute("aria-label", "Playback speed");
  const speedButtons = ["1", "2", "auto"].map(mode => {
    const option = make("button", {type: "button", textContent: mode === "auto" ? "Auto" : `${mode}×`});
    option.dataset.speed = mode;
    option.addEventListener("click", () => setSpeed(mode));
    return option;
  });
  speeds.append(...speedButtons);
  const proxyToggle = make("input", {type: "checkbox"});
  const proxyLabel = make("label");
  proxyLabel.append(proxyToggle, make("i"), "Proxy");
  const checks = make("div", {className: "checks"});
  checks.append(proxyLabel);
  const transport = make("div", {className: "transport paused"});
  transport.append(playButton, scrub, time, speeds, checks);
  $(".memory-transport").append(transport);

  let scene = null;
  let last = 0;
  let preview = true;
  let userPaused = false;
  let visible = false;
  let speed = "auto";
  let peel = 0;
  let peelTarget = 0;
  let boxTimer = 0;
  const flights = new Set();

  const pills = scenes.map((item, index) => {
    const pill = make("button", {type: "button", textContent: item.title});
    pill.setAttribute("role", "tab");
    pill.addEventListener("click", () => select(index));
    return pill;
  });
  const picker = $(".memory-pills");
  picker.append(...pills);
  picker.addEventListener("keydown", event => {
    const step = {ArrowRight: 1, ArrowLeft: -1}[event.key];
    if (!step) return;
    event.preventDefault();
    const index = Math.min(scenes.length - 1, Math.max(0, scenes.indexOf(scene) + step));
    select(index);
    pills[index].focus();
  });

  function select(index) {
    const item = scenes[index];
    if (item === scene) return;
    const first = !scene;
    scene = item;
    cancelFlights();
    hideBox();
    pills.forEach((pill, i) => pill.setAttribute("aria-selected", String(i === index)));
    const apply = () => {
      note.replaceChildren(make("strong", {textContent: "With memory"}), `, ${item.note[0]}; without, ${item.note[1]}.`);
      host.classList.remove("is-switching");
    };
    if (first) apply();
    else {
      host.classList.add("is-switching");
      setTimeout(apply, 180);
    }

    const file = name => `media/memory/${item.id}/${name}`;
    poster.src = file("poster.webp");
    poster.hidden = false;
    video.src = file("walkthrough.mp4");
    cells.seen.querySelector("img").src = file("history-detail.webp");
    cells.seen.querySelector("img").alt = `Retrieved frame from ${item.title}`;
    cells.seen.querySelector("figcaption").textContent = `Seen · ${seconds(item.seen)}`;
    for (const panel of panels) {
      const image = cells[panel].querySelector("img");
      image.src = file(`${item.back}-${panel}-detail.webp`);
      image.alt = `${cells[panel].querySelector("figcaption").textContent} at the return to ${item.title}`;
      image.style.objectPosition = item.fit ?? "";
    }

    for (const shot of ["seen", "back"]) {
      const label = `${shot === "seen" ? "Seen" : "Return"} ${seconds(item[shot])}`;
      const at = item[shot] / (item.length - 1) * 100;
      ticks[shot].style.left = `${at}%`;
      ticks[shot].dataset.label = label;
      ticks[shot].dataset.edge = at > 88 ? "end" : at < 12 ? "start" : "";
      ticks[shot].title = label;
      ticks[shot].setAttribute("aria-label", `Jump to ${label}`);
    }
    // Before the first playback every slot shows its snapshot; later scenes start empty.
    preview = first;
    keep(first ? Infinity : 0);
    last = 0;
    fill.style.width = "0%";
    time.textContent = `0:00 / ${clock(item.length / fps)}`;
    userPaused = false;
    if (visible) video.play().catch(() => {});
  }

  function keep(frame) {
    ticks.seen.toggleAttribute("data-kept", frame >= scene.seen);
    ticks.back.toggleAttribute("data-kept", frame >= scene.back);
    cells.seen.toggleAttribute("data-kept", frame >= scene.seen);
    for (const panel of panels) cells[panel].toggleAttribute("data-kept", frame >= scene.back);
    if (frame >= scene.back) drawLinks(false);
    else links.replaceChildren();
  }

  const frameOf = () => Math.min(scene.length - 1, Math.floor(video.currentTime * fps + 0.01));

  function tick() {
    if (scene && video.duration) {
      const frame = frameOf();
      fill.style.width = `${frame / (scene.length - 1) * 100}%`;
      time.textContent = `${clock(video.currentTime)} / ${clock(video.duration)}`;
      if (!video.paused && !video.seeking) advance(frame);
      pace();
    }
    peelStep();
    transport.classList.toggle("paused", video.paused);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // A forward step across a sample captures it.
  function advance(frame) {
    if (preview) { preview = false; keep(frame); }
    else if (frame > last) {
      if (last < scene.seen && scene.seen <= frame) capture("seen");
      if (last < scene.back && scene.back <= frame) capture("back");
    }
    last = frame;
  }

  // Auto speeds up after the landmark is seen and eases back to 1× before the return.
  function autoRate(t) {
    const rise = [scene.seen / fps + 0.3, scene.seen / fps + 1.5];
    const fall = [scene.back / fps - 2.4, scene.back / fps - 0.8];
    const amount = smooth(clamp01((t - rise[0]) / (rise[1] - rise[0]))) * smooth(clamp01((fall[1] - t) / (fall[1] - fall[0])));
    return 1 + (fastest - 1) * amount;
  }

  function pace() {
    const rate = speed === "auto" ? autoRate(video.currentTime) : Number(speed);
    if (Math.abs(video.playbackRate - rate) > 0.04 || (rate === 1 && video.playbackRate !== 1)) video.playbackRate = rate;
    const shown = video.playbackRate;
    const text = `×${Math.abs(shown - Math.round(shown)) < 0.05 ? Math.round(shown) : shown.toFixed(1)}`;
    if (speed === "auto") speedButtons[2].textContent = `Auto ${text}`;
    stage.toggleAttribute("data-fast", shown > 1.05 && !video.paused);
    if (shown > 1.05) rateLabels.forEach(label => { label.textContent = text; });
  }

  function setSpeed(mode) {
    speed = mode;
    speedButtons.forEach(option => option.setAttribute("aria-pressed", String(option.dataset.speed === mode)));
    speedButtons[2].textContent = "Auto";
    if (scene) pace();
  }
  setSpeed("auto");

  // Peel: dragging the handle lifts the generated frames off the proxy, in both panels at once.
  let drawn = "";
  function peelStep() {
    peel += (peelTarget - peel) * 0.22;
    if (Math.abs(peelTarget - peel) < 0.001) peel = peelTarget;
    stage.style.setProperty("--edge", `${peel * 50}%`);
    stage.toggleAttribute("data-peeling", peel > 0.002);
    const width = Math.round(peel * 448);
    const live = poster.hidden && video.readyState >= 2;
    if (!live && !(poster.complete && poster.naturalWidth)) return;
    const key = `${width}|${live ? video.currentTime : poster.src}`;
    if (key === drawn) return;
    drawn = key;
    pen.clearRect(0, 0, 896, 256);
    if (width < 1) return;
    const [source, top] = live ? [video, 30] : [poster, 0];
    for (const left of [0, 448]) pen.drawImage(source, 0, top, width, 256, left, 0, width, 256);
  }

  function peelAt(event) {
    if (!proxyToggle.checked) return;
    const box = stage.getBoundingClientRect();
    const half = box.width / 2;
    const x = event.clientX - box.left;
    peelTarget = peel = clamp01((x < half ? x : x - half) / half);
  }

  // The part of a crop that its cover-fitted tile shows, as [x, y, w, h] of the full frame (7:4).
  // Outlining this region keeps the box, the flight and the tile the same shape.
  function visibleBox([x, y, w, h], cell) {
    const tile = cell.querySelector("span").getBoundingClientRect();
    const position = cell.querySelector("img").style.objectPosition || "50% 50%";
    const [ox, oy] = position.split(" ").map(value => parseFloat(value) / 100);
    const target = tile.width / tile.height;
    const aspect = (w * 7) / (h * 4);
    if (aspect > target) {
      const share = target / aspect;
      return [x + w * (1 - share) * ox, y, w * share, h];
    }
    const share = aspect / target;
    return [x, y + h * (1 - share) * oy, w, h * share];
  }

  // Crop boxes on the video, in stage percentages: one per panel.
  function boxRects(shot) {
    const [x, y, w, h] = shot === "seen" ? visibleBox(scene.seenBox, cells.seen) : visibleBox(scene.backBox, cells.with);
    return [0, 1].map(side => ({left: (side + x) * 50, top: y * 100, width: w * 50, height: h * 100}));
  }

  function showBox(shot, hold = false) {
    clearTimeout(boxTimer);
    boxRects(shot).forEach((rect, i) => {
      for (const [key, value] of Object.entries(rect)) boxes[i].style[key] = `${value}%`;
    });
    stage.toggleAttribute("data-box", true);
    if (!hold) boxTimer = setTimeout(hideBox, 1800);
  }

  function hideBox() {
    clearTimeout(boxTimer);
    stage.removeAttribute("data-box");
  }

  // Where a normalized point of the source image lands inside a cover-fitted cell.
  function pointIn(cell, [px, py]) {
    const image = cell.querySelector("img");
    const rect = cell.querySelector("span").getBoundingClientRect();
    const scale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const [ox, oy] = (image.style.objectPosition || "50% 50%").split(" ").map(value => parseFloat(value) / 100);
    return [rect.left + (rect.width - width) * ox + px * width, rect.top + (rect.height - height) * oy + py * height];
  }

  // Paired lines from the landmark in the seen close-up to the same spot in both returns.
  function drawLinks(animate) {
    const images = Object.values(cells).map(cell => cell.querySelector("img"));
    if (images.some(image => !image.complete || !image.naturalWidth)) {
      Promise.all(images.map(image => image.decode().catch(() => {}))).then(() => {
        if (cells.with.hasAttribute("data-kept")) drawLinks(animate);
      });
      return;
    }
    const origin = links.getBoundingClientRect();
    const local = ([x, y]) => [x - origin.left, y - origin.top];
    const [x1, y1] = local(pointIn(cells.seen, scene.pair[0]));
    const nodes = [];
    panels.forEach((panel, index) => {
      const [x2, y2] = local(pointIn(cells[panel], scene.pair[1]));
      const line = shape("line", {x1, y1, x2, y2});
      const dot = shape("circle", {cx: x2, cy: y2, r: 3.5});
      nodes.push(line, dot);
      // The tag straddles the tile's bottom edge below the landmark, naming it without covering it.
      const tag = tags[panel];
      tag.style.visibility = "";
      const tile = cells[panel].querySelector("span").getBoundingClientRect();
      const [px] = pointIn(cells[panel], scene.pair[1]);
      const half = tag.offsetWidth / 2 + 4;
      tag.style.left = `${Math.min(tile.width - half, Math.max(half, px - tile.left))}px`;
      tag.style.top = `${tile.height - tag.offsetHeight / 2}px`;
      if (animate && !still.matches) {
        const length = Math.hypot(x2 - x1, y2 - y1);
        line.style.strokeDasharray = length;
        line.animate([{strokeDashoffset: length}, {strokeDashoffset: 0}], {duration: 520, delay: index * 90, easing: "cubic-bezier(.3, 0, .2, 1)", fill: "backwards"});
        dot.style.transformOrigin = `${x2}px ${y2}px`;
        dot.animate([{opacity: 0, transform: "scale(0)"}, {opacity: 1, transform: "scale(1)"}], {duration: 240, delay: 460 + index * 90, fill: "backwards"});
        tag.animate([
          {opacity: 0, transform: "translate(-50%, -6px) scale(.6)"},
          {opacity: 1, transform: "translate(-50%, 0) scale(1)"},
        ], {duration: 420, delay: 620 + index * 140, easing: "cubic-bezier(.34, 1.56, .64, 1)", fill: "backwards"});
      }
    });
    links.replaceChildren(...nodes, shape("circle", {cx: x1, cy: y1, r: 3.5}));
  }

  function seekFrame(frame) {
    preview = false;
    video.currentTime = (frame + 0.5) / fps;
    last = frame;
    keep(frame);
    fill.style.width = `${frame / (scene.length - 1) * 100}%`;
  }

  function jump(shot) {
    userPaused = true;
    video.pause();
    cancelFlights();
    seekFrame(scene[shot]);
    keep(scene[shot] - 1);
    capture(shot, true);
  }

  // Flash, outline the crop on the video, then fly each crop from its box into its slot.
  function capture(shot, hold = false) {
    const names = shot === "seen" ? ["seen"] : panels;
    ticks[shot].toggleAttribute("data-kept", true);
    names.forEach(name => cells[name].toggleAttribute("data-kept", true));
    showBox(shot, hold);
    if (shot === "back") for (const tag of Object.values(tags)) tag.style.visibility = "hidden";
    const box = stage.getBoundingClientRect();
    if (still.matches || !Element.prototype.animate || box.bottom < 0 || box.top > innerHeight) {
      if (shot === "back") drawLinks(false);
      return;
    }
    flash.animate([{opacity: 0}, {opacity: .6, offset: .12}, {opacity: 0}], {duration: 320, easing: "ease-out"});
    const ping = make("i", {className: "memory-ping"});
    ticks[shot].append(ping);
    ping.animate([{transform: "scale(1)", opacity: .9}, {transform: "scale(2.4)", opacity: 0}], {duration: 600, easing: "ease-out"})
      .finished.finally(() => ping.remove());

    const rects = boxRects(shot).map(r => ({
      left: box.left + r.left / 100 * box.width, top: box.top + r.top / 100 * box.height,
      width: r.width / 100 * box.width, height: r.height / 100 * box.height,
    }));
    const css = r => ({left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`});
    let pending = names.length;
    const landed = () => { if (--pending === 0 && shot === "back") drawLinks(true); };
    names.forEach((name, index) => {
      const cell = cells[name];
      const to = cell.querySelector("span").getBoundingClientRect();
      // The seen frame belongs to the shared prefix; it leaves from the With Memory panel.
      const from = rects[name === "without" ? 0 : 1];
      const image = cell.querySelector("img");
      const flight = make("img", {className: "memory-flight", src: image.currentSrc || image.src, alt: ""});
      flight.style.objectPosition = image.style.objectPosition;
      flight.setAttribute("aria-hidden", "true");
      document.body.append(flight);
      cell.classList.add("is-flying");
      const animation = flight.animate([
        {...css(from), opacity: 0},
        {...css(from), opacity: 1, offset: .2},
        {...css(to), opacity: 1},
      ], {duration: 760, delay: 260 + index * 70, easing: "cubic-bezier(.5, 0, .2, 1)", fill: "both"});
      flights.add(animation);
      const done = () => {
        flights.delete(animation);
        flight.remove();
        image.style.transition = "none";
        cell.classList.remove("is-flying");
        image.offsetWidth;
        image.style.transition = "";
      };
      animation.finished.then(() => { done(); landed(); }, done);
    });
  }

  function cancelFlights() {
    for (const animation of [...flights]) animation.cancel();
  }

  // Plays once and holds the last frame; playing again starts over with empty slots.
  function start() {
    if (video.ended) { cancelFlights(); seekFrame(0); }
    hideBox();
    userPaused = false;
    video.play().catch(() => {});
  }
  playButton.addEventListener("click", () => {
    if (video.paused) start();
    else { userPaused = true; video.pause(); }
  });
  const seekTo = event => {
    const box = scrub.getBoundingClientRect();
    cancelFlights();
    hideBox();
    seekFrame(Math.round(clamp01((event.clientX - box.left) / box.width) * (scene.length - 1)));
  };
  scrub.addEventListener("pointerdown", event => { scrub.setPointerCapture(event.pointerId); seekTo(event); });
  scrub.addEventListener("pointermove", event => { if (scrub.hasPointerCapture(event.pointerId)) seekTo(event); });
  scrub.addEventListener("keydown", event => {
    const step = {ArrowLeft: -fps, ArrowRight: fps}[event.key];
    if (step) seekFrame(Math.min(scene.length - 1, Math.max(0, frameOf() + step)));
  });
  for (const shot of ["seen", "back"]) {
    ticks[shot].addEventListener("pointerdown", event => event.stopPropagation());
    ticks[shot].addEventListener("click", event => { event.stopPropagation(); jump(shot); });
  }
  for (const [name, cell] of Object.entries(cells)) {
    const shot = name === "seen" ? "seen" : "back";
    cell.addEventListener("click", () => jump(shot));
    cell.addEventListener("pointerenter", () => showBox(shot, true));
    cell.addEventListener("pointerleave", () => { if (!userPaused) hideBox(); });
  }

  // With the proxy on, the peel opens to half and follows drags across either panel.
  proxyToggle.addEventListener("change", () => {
    stage.toggleAttribute("data-peel", proxyToggle.checked);
    peelTarget = proxyToggle.checked ? 0.5 : 0;
  });
  stage.addEventListener("pointerdown", event => {
    if (!proxyToggle.checked) return;
    stage.setPointerCapture(event.pointerId);
    peelAt(event);
  });
  stage.addEventListener("pointermove", event => { if (stage.hasPointerCapture(event.pointerId)) peelAt(event); });

  video.addEventListener("playing", () => { poster.hidden = true; });
  video.addEventListener("seeked", () => { if (!preview) poster.hidden = true; });
  video.addEventListener("ended", () => advance(scene.length - 1));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) video.pause();
    else if (!userPaused && !video.ended) video.play().catch(() => {});
  }, {threshold: .4}).observe(stage);
  addEventListener("resize", () => {
    cancelFlights();
    if (cells.with.hasAttribute("data-kept")) drawLinks(false);
  });
  addEventListener("scroll", cancelFlights, {passive: true});

  select(0);
})();
