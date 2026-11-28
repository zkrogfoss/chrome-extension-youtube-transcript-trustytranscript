// TrustyTranscript: copies the open video's transcript, from a button under the video or from the toolbar popup.
// It reads YouTube's own transcript panel (opens it if needed, closes it again), so nothing leaves the browser.
"use strict";

// Old and newer transcript panel layouts; both are tried.
const SEGMENT = "ytd-transcript-segment-renderer, transcript-segment-view-model";
// Matches the old "engagement-panel-searchable-transcript" and newer ids such as "PAmodern_transcript_view".
const PANEL = 'ytd-engagement-panel-section-list-renderer[target-id*="transcript" i]';
const OPEN = "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED";
const TIME = /^(\d+:)?\d{1,2}:\d{2}$/;

let cache = null; // { id, segs: [{ t, text }] } for the current video
let pending = null; // text ready to copy when the browser refused the first copy
let busy = false;
let showButton = false; // off until the saved choice is read, so a hidden button never flashes on load

const videoId = () => (location.pathname === "/watch" ? new URLSearchParams(location.search).get("v") : null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- reading the transcript ----------

function parse(seg) {
  const tEl = seg.querySelector(".segment-timestamp");
  const xEl = seg.querySelector(".segment-text");
  if (xEl) return { t: (tEl?.textContent || "").trim(), text: xEl.textContent.trim() };
  // Newer layout: no stable class names, so split the visible text into the time line and the rest.
  const lines = seg.innerText.split("\n").map((s) => s.trim()).filter(Boolean);
  const t = lines.find((l) => TIME.test(l)) || "";
  // Screen-reader labels such as "2 seconds" sit next to the time; they are not caption text.
  const text = lines.filter((l) => l !== t && !/^\d+ (second|minute|hour)s?\b/i.test(l)).join(" ");
  return { t, text };
}

function readSegments() {
  return [...document.querySelectorAll(SEGMENT)].map(parse).filter((s) => s.text);
}

const openPanels = () => [...document.querySelectorAll(PANEL)].filter((p) => p.getAttribute("visibility") === OPEN);

// While reading a panel we opened, it is moved off-screen so the page doesn't jump. Off-screen, not hidden:
// the newer layout is read with innerText, which is empty for hidden elements.
const hideStyle = document.createElement("style");
hideStyle.textContent = `html.trustytranscript-reading ${PANEL} {
  position: fixed !important; left: -10000px !important; top: 0 !important; width: 400px !important; }`;

function closePanels() {
  for (const p of openPanels()) {
    const close = p.querySelector('#visibility-button button, button[aria-label*="close" i]');
    if (close) close.click();
    // No close button found: hide it the way YouTube marks a closed panel.
    else p.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
  }
}

function showTranscriptButton() {
  // The "Show transcript" button at the end of the description; its class doesn't depend on the page language.
  return document.querySelector("ytd-video-description-transcript-section-renderer button");
}

// Waits until the segment list stops growing: right after opening, an earlier video's list may still be there.
async function waitForSegments() {
  let last = -1;
  let same = 0;
  for (let i = 0; i < 48; i++) {
    await sleep(250);
    const n = document.querySelectorAll(SEGMENT).length;
    same = n > 0 && n === last ? same + 1 : 0;
    last = n;
    if (same >= 2 && i >= 3) return readSegments();
  }
  throw new Error("The transcript didn't load. Open it once with Show transcript, then try again.");
}

async function transcript(withTimes) {
  const id = videoId();
  if (!id || !document.querySelector("video")) throw new Error("Open a YouTube video first.");
  if (cache?.id !== id) {
    // A panel the user opened stays open and visible; one we open is read off-screen and closed again.
    const opened = !openPanels().length;
    if (opened) {
      const b = showTranscriptButton();
      if (!b) throw new Error("This video has no transcript.");
      if (!hideStyle.isConnected) document.head.append(hideStyle);
      document.documentElement.classList.add("trustytranscript-reading");
      b.click();
    }
    try {
      const segs = await waitForSegments();
      if (videoId() !== id) throw new Error("The video changed. Try again.");
      if (!segs.length) throw new Error("This video has no transcript.");
      cache = { id, segs };
    } finally {
      if (opened) {
        closePanels();
        // Let YouTube finish closing before the panel may show again; not awaited, so the copy isn't delayed.
        setTimeout(() => document.documentElement.classList.remove("trustytranscript-reading"), 400);
      }
    }
  }
  return format(cache.segs, withTimes);
}

function format(segs, withTimes) {
  if (withTimes) return segs.map((s) => (s.t ? `${s.t} ${s.text}` : s.text)).join("\n");
  return segs.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
}

const words = (text) => text.split(/\s+/).filter(Boolean).length;

async function withTimes() {
  try {
    return (await chrome.storage.local.get("times")).times === true;
  } catch {
    return false;
  }
}

// The popup copies by itself; it only asks for the text.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.cmd !== "get") return false;
  transcript(msg.times === true).then(
    (text) => reply({ text, words: words(text) }),
    (e) => reply({ error: e.message })
  );
  return true;
});

// ---------- the button under the video ----------

const css = new CSSStyleSheet();
css.replaceSync(`
  :host { --fg: #0f0f0f; --bg: rgba(0,0,0,.05); --hover: rgba(0,0,0,.1);
    display: inline-flex; align-items: center; vertical-align: middle;
    font: 500 14px/1 "Roboto", "Arial", sans-serif; }
  :host-context(html[dark]) { --fg: #f1f1f1; --bg: rgba(255,255,255,.1); --hover: rgba(255,255,255,.2); }
  .wrap { display: inline-flex; align-items: center; }
  button { width: 36px; height: 36px; border: 0; border-radius: 50%; padding: 0; cursor: pointer;
    display: grid; place-items: center; background: var(--bg); color: var(--fg); transition: background .15s; }
  button:hover { background: var(--hover); }
  button:focus-visible { outline: 2px solid var(--fg); outline-offset: 2px; }
  svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .busy svg { animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .35; } }
  /* Slides out to the left of the button; collapsed it takes no space, so the button's sides stay even. */
  .msg { display: grid; grid-template-columns: 0fr; transition: grid-template-columns .25s ease; color: var(--fg); white-space: nowrap; }
  .msg.on { grid-template-columns: 1fr; }
  .clip { overflow: hidden; min-width: 0; }
  /* The gap sits inside the clipped part, so it disappears with the text. */
  .text { display: inline-block; padding-right: 10px; }
  @media (prefers-reduced-motion: reduce) { .msg, button { transition: none; } .busy svg { animation: none; } }
`);

const NS = "http://www.w3.org/2000/svg";
const ICON = "M4 6h16M4 10h16M4 14h11M4 18h7"; // lines of text
const DONE = "M5 12l5 5L20 7";

function svg(d) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  s.append(p);
  return s;
}

// YouTube enforces Trusted Types (no innerHTML), so the UI is built with createElement in a shadow root.
const host = document.createElement("span");
host.className = "trustytranscript";
// YouTube's own styles override margins set inside the shadow root.
host.style.marginLeft = "12px";
const root = host.attachShadow({ mode: "open" });
root.adoptedStyleSheets = [css];
const wrap = document.createElement("span");
wrap.className = "wrap";
const btn = document.createElement("button");
btn.type = "button";
btn.title = "Copy transcript";
btn.setAttribute("aria-label", "Copy transcript");
btn.append(svg(ICON));
const msg = document.createElement("span");
msg.className = "msg";
msg.setAttribute("role", "status");
const clip = document.createElement("span");
clip.className = "clip";
const msgText = document.createElement("span");
msgText.className = "text";
clip.append(msgText);
msg.append(clip);
wrap.append(msg, btn);
root.append(wrap);

let hideTimer = 0;
function show(text, kind = "") {
  clearTimeout(hideTimer);
  msgText.textContent = text;
  msg.className = `msg on ${kind}`;
  btn.replaceChildren(svg(kind === "ok" ? DONE : ICON));
  if (kind !== "warn" && text !== "Copying…") {
    hideTimer = setTimeout(() => {
      msg.className = "msg";
      btn.replaceChildren(svg(ICON));
    }, kind === "err" ? 6000 : 2500);
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    pending = null;
    show(`Copied ${words(text).toLocaleString()} words`, "ok");
  } catch {
    // Loading took too long for the browser to treat it as part of the click; the next click copies at once.
    pending = text;
    show("Ready: click again to copy", "warn");
  }
}

btn.addEventListener("click", async () => {
  btn.blur(); // so Space keeps pausing the video
  if (busy) return;
  if (pending) return copy(pending);
  busy = true;
  wrap.classList.add("busy");
  show("Copying…");
  try {
    await copy(await transcript(await withTimes()));
  } catch (e) {
    show(e.message, "err");
  }
  busy = false;
  wrap.classList.remove("busy");
});

function mount(tries = 0) {
  const watching = !!videoId();
  host.hidden = !watching;
  // Inline display: the shadow stylesheet's :host { display: inline-flex } would otherwise keep a [hidden] host visible.
  host.style.display = watching && showButton ? "" : "none";
  if (!watching || !showButton) return;
  const owner = document.querySelector("ytd-watch-metadata #owner");
  if (!owner) {
    if (tries < 20) setTimeout(() => mount(tries + 1), 500);
    return;
  }
  if (host.parentNode !== owner) owner.append(host);
}

document.addEventListener("yt-navigate-finish", () => {
  cache = null;
  pending = null;
  clearTimeout(hideTimer);
  msg.className = "msg";
  btn.replaceChildren(svg(ICON));
  mount();
});

// The popup's "Show button under the video" switch. On unless turned off; changes apply without reloading the page.
const setShow = (value) => {
  showButton = value !== false;
  mount();
};
chrome.storage.local.get("showButton").then((s) => setShow(s.showButton), () => setShow(true));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.showButton) setShow(changes.showButton.newValue);
});
