# TrustyTranscript for YouTube

Copy a YouTube video's transcript in one click, with or without timestamps. Use it from the toolbar or from the button right under the video.

![TrustyTranscript popup in light and dark theme](screenshots/readme-popup.png)

## Install (Chrome or Brave)

1. Open `chrome://extensions` (Brave: `brave://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder.
3. Reload any YouTube tab that was already open.

## Use

- **Under the video**, next to Subscribe: click the lines button. The transcript is on your clipboard.

  <img src="screenshots/readme-under-video.png" alt="The button next to Subscribe, before and after a click" width="440">

- **In the popup** (toolbar icon): **Copy transcript**, a switch for timestamps, a switch to show or hide the button under the video (on by default), and a light/dark toggle.

Without timestamps you get one block of text, ready to paste into an AI chat or a note. With timestamps you get one line per caption, such as `0:04 to this test video`.

It reads YouTube's own transcript panel: it opens the panel, reads it and closes it again. Videos without captions have no transcript. If loading takes a while, the browser may refuse the copy; the button then says **Ready: click again to copy**, and the next click copies at once.

## Privacy

No network access, no analytics. The only things saved are your timestamps choice and whether to show the button under the video. It runs only on youtube.com.

## Files

| File | Job |
| --- | --- |
| `manifest.json` | Runs only on youtube.com; asks only for storage (your two choices) |
| `content.js` | Reads the transcript and adds the button under the video |
| `popup.html`, `popup.js` | The toolbar popup |
| `theme.js` | Light/dark toggle for the popup |

## License

Copyright (c) 2026 zkrogfoss. [MIT](LICENSE), without any warranty.
