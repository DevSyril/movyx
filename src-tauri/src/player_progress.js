// Injected into every frame of the app window (see lib.rs); acts only inside
// the embedded players. Keeps the app (the top page) informed of the playback
// position, and starts the video where the person had left it.
//
// The frame says hello until the app answers with the position to resume at
// (0: from the start). Nothing is reported before that, so the first seconds
// of a video never overwrite the position to resume at.
(() => {
  if (window.top === window) return;
  // Keep in step with PLAYER_HOSTS in guard.rs and in src/history/embedded.ts.
  if (!/(^|\.)(vidy\.st|vidzy\.org|moviez\.ac|uqload\.vc|doply\.net|playmogo\.com)$/i.test(location.hostname)) return;

  const MIN_DURATION = 120; // shorter videos are ads
  const REPORT_EVERY = 5; // seconds
  const send = (message) => window.top.postMessage(message, "*");

  /** The film: the longest video of the page. */
  const film = () =>
    [...document.querySelectorAll("video")]
      .filter((v) => Number.isFinite(v.duration) && v.duration >= MIN_DURATION)
      .sort((a, b) => b.duration - a.duration)[0];

  let resumeAt = null; // null: the app has not answered yet
  let resumed = false;
  let reported = -1;

  window.addEventListener("message", (event) => {
    if (event.source !== window.top || !event.data || event.data.type !== "movyx:resume") return;
    if (resumeAt === null && Number.isFinite(event.data.at)) resumeAt = Math.max(0, event.data.at);
  });

  const report = (video, ended) => {
    reported = video.currentTime;
    send({ type: "movyx:progress", position: video.currentTime, duration: video.duration, ended });
  };

  setInterval(() => {
    if (resumeAt === null) return send({ type: "movyx:hello" });
    const video = film();
    if (!video) return;
    if (!resumed) {
      // Seek once it really plays: players reset the position while loading.
      if (video.paused || !(video.currentTime > 0)) return;
      resumed = true;
      if (resumeAt > 0 && resumeAt < video.duration && Math.abs(video.currentTime - resumeAt) > 5) {
        video.currentTime = resumeAt;
        return;
      }
    }
    if (video.seeking) return;
    const moved = Math.abs(video.currentTime - reported);
    if (moved >= REPORT_EVERY || (moved > 0 && (video.paused || video.ended))) report(video, video.ended);
  }, 1000);
})();
