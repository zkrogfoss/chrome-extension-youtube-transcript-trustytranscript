// Popup: asks the YouTube tab for the transcript and copies it here.
"use strict";

const copyBtn = document.getElementById("copy");
const label = document.getElementById("label");
const times = document.getElementById("times");
const note = document.getElementById("note");
let pending = null; // text ready when the browser refused the first copy
const what = document.getElementById("what");
// The line under the button says what a click copies, following the timestamps switch.
const describe = () => {
  what.textContent = times.checked ? "One line per caption, with times" : "One block of plain text";
};

function say(text, kind = "") {
  note.textContent = text;
  note.className = kind;
}

const words = (text) => text.split(/\s+/).filter(Boolean).length;

async function write(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older path that still works from an extension popup when the async clipboard API is refused.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

async function copy(text) {
  if (await write(text)) {
    pending = null;
    label.textContent = "Copy transcript";
    say(`Copied ${words(text).toLocaleString()} words.`);
  } else {
    pending = text;
    label.textContent = "Copy now";
    say("Ready. Click Copy now.");
  }
}

copyBtn.addEventListener("click", async () => {
  if (pending) return copy(pending);
  copyBtn.disabled = true;
  say("Reading the transcript…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    // Throws when the tab has no TrustyTranscript content script (not YouTube, or opened before install).
    const res = await chrome.tabs.sendMessage(tab.id, { cmd: "get", times: times.checked });
    if (res?.error) say(res.error, "err");
    else await copy(res.text);
  } catch {
    say("Open a YouTube video first. If it's already open, reload the page.", "err");
  }
  copyBtn.disabled = false;
});

times.addEventListener("change", () => {
  pending = null;
  label.textContent = "Copy transcript";
  describe();
  chrome.storage.local.set({ times: times.checked });
});

const show = document.getElementById("show");
show.addEventListener("change", () => chrome.storage.local.set({ showButton: show.checked }));

chrome.storage.local.get(["times", "showButton"]).then((s) => {
  times.checked = s.times === true;
  show.checked = s.showButton !== false; // on unless the user turned it off
  describe();
});
