/*
 * Promo video + chapters. This is the only file to edit when the video is
 * re-exported or re-timed; teaser.js builds the player from it.
 *
 * video.src / poster   paths relative to index.html
 * video.duration       seconds; used before metadata loads (the real length wins after)
 * chapters[]           in playback order; each runs until the next one starts
 *   id                 slug, also deep-linkable as index.html#video=<id>
 *   title              label shown on the progress bar and in the chapter menu
 *   start              seconds (62.4) or "m:ss.s" ("1:02.4")
 *
 * Section starts follow worldrender-promo/index.html. Results starts with the score page.
 */
window.WORLDRENDER_TEASER = {
  video: {
    src: "media/teaser/teaser.mp4",
    poster: "media/teaser/poster.webp",
    duration: 210.67,
  },
  chapters: [
    { id: "proxies",      title: "Proxies",         start: "0:00"   },
    { id: "views",        title: "Views & Buffers", start: 17.233333333 },
    { id: "scale",        title: "Scale",           start: "0:32.4" },
    { id: "trajectories", title: "Trajectories",    start: "0:39.4" },
    { id: "showcase",     title: "Showcase",        start: "1:00.0" },
    { id: "memory",       title: "Memory",          start: "1:19.4" },
    { id: "benchmark",    title: "Benchmark",       start: "2:29.1" },
    { id: "results",      title: "Results",         start: "3:10.2" },
  ],
};
