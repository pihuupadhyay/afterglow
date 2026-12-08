# Afterglow

A local journal for the things you want to remember, formerly named Stillroom. [Open the live demo](https://pihuupadhyay.github.io/stillroom/). The existing site address, vaults, backups, and saved card layouts still work.

![Afterglow’s Today workspace](docs/glow-night.png)

[Day workspace](docs/shimmer-day.png) · [Sign-in](docs/shimmer-sign-in.png) · [Opening transition](docs/accent-opening.png) · [People](docs/accent-people.png) · [Timeline](docs/accent-timeline.png) · [Mobile editor](docs/accent-editor.png)

Select **Explore sample** to look around without signing in. To keep your own entries, choose **Sign up** and create a local notebook in two steps: username, then passcode. An older notebook becomes a named notebook the first time you open it with your existing passcode. The sample is never copied into the vault.

## Run it

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>. No install or build. Use HTTPS or localhost for Web Crypto. Run the tests with Node.js 20 or later: `node --test tests/*.test.cjs`.

## What it does

- Write, edit, and delete entries on a date-based timeline. Pick an optional mood above any entry: Great, Good, Meh, Bad, or Awful. Older mood labels are mapped to the corresponding point on the five-level scale.
- Start on **Today** for a quick memory, recent entries, a seven-day calendar strip, and a writing prompt.
- The interface adapts spacing, corner radii, and control variants from Figma’s [Simple Design System](https://www.figma.com/community/file/1380235722331273046/simple-design-system) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). [Inter](https://rsms.me/inter/) is self-hosted under the [SIL Open Font License](assets/Inter-LICENSE.txt).
- Today’s board can be rearranged by dragging a card’s grip or using its arrow buttons. The order is a browser preference; it does not contain journal data.
- The visual direction adapts Isobel Baker’s [Free Digital Agency Website Template](https://www.figma.com/community/file/1606961616113225360/free-digital-agency-website-template-7-screens-light-dark-mode-colour-variables-for-figma) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) with an original animated holographic background, [Oswald](https://fonts.google.com/specimen/Oswald) display type ([SIL Open Font License](assets/Oswald-LICENSE.txt)), and [Lucide vectors from Figma Community](https://www.figma.com/community/file/1400832564720554478/lucide-icons).
- The pearl-lavender 3D objects use recolored CC0 clay renders from Vijay Verma’s [3dicons Figma Community library](https://www.figma.com/community/file/1030350068466019692/3dicons-open-source-3d-icon-library). They respond to hover when motion is enabled; the prompt object changes with its question. Memory covers match broad themes against six credited photos on-device. No entry text is sent to a photo service. The sidebar uses [Space Grotesk](https://fonts.google.com/specimen/Space%2BGrotesk) under the [SIL Open Font License](assets/SpaceGrotesk-LICENSE.txt). See [Art credits](credits.html).
- Review streaks, word counts, and self-rated moods under **Insights**; find suggested or manually tagged names under **People**.
- Open **Reminders** from the sidebar to set a daily writing time. **Journal chat** still retrieves linked passages by name, topic, or date on your device.
- The **ASMR sounds** switch in the sidebar, Settings, or footer enables locally synthesized taps, paper rustles, chimes, and a soft squish synchronized with the 3D icon’s hover animation. Sounds are off by default; reduced motion also skips the icon squish.
- Use **Today** for a quick entry or choose any day in the calendar. Days with entries have dots; you can keep more than one entry on a date. Arrow keys move between days and Page Up/Down changes month.
- The editor keeps optional date, tags, and people under **Add to entry**. Collapse **Browse entries** for a full-width writing surface.
- Open **AI edit** to draft from notes, lightly polish a passage, or ask for starter questions. Suggestions never modify or save text unless you choose to use them.
- Follow an entry’s matching tags and shared words in **Threads**. No sentiment inference or remote AI.
- Sign in locally with your username and passcode. Use a recovery key to reset a forgotten passcode, or choose **Forgot password? → Start over instead** to erase the local vault and create a new one. Download an encrypted copy first if you might recover the old passcode later.
- **Settings** includes a local display name, System/Day/Night appearance, vault lock and reset, readable JSON export or clipboard copy, in-app writing reminders, and a consent-gated ambient recorder.
- Optional Cloudflare Workers AI editing uses a [separate cloud connection](docs/cloud-setup.md). Try it in the sample without signing in, using fictional excerpts (700 characters, 20 shared requests per day). Private notebooks have their own limits. The **Cloud AI** switch is off until you opt in.
- The same sidebar follows every notebook view. Hide it for a full-width page or open it as a drawer on phones. The **Day/Night** switch remembers your theme. Page content rises into place without fading; **Pause motion** and your device’s reduced-motion setting turn motion off.
- Insights rises as one panel. The logo keeps its typeface and twirls only the star on hover. After a successful unlock, a star circles the Stillroom title once before Today loads, unless motion is paused or reduced.

## How it works

[`threads.js`](src/threads.js) indexes tags and normalized words in separate maps of posting sets. A candidate needs one shared tag or two nontrivial shared words. Ranking weights tag Jaccard similarity at 76% and word Jaccard similarity at 24%. The interface explains each match rather than displaying a made-up “insight.” Index construction is linear in normalized input and postings, plus topic sorting. A lookup walks postings for the selected page, ranks candidates, and returns the top matches; it does not compare every pair of pages.

[`vault.js`](src/vault.js) uses Web Crypto: PBKDF2-SHA-256 with a 16-byte random salt and 600,000 iterations, and AES-256-GCM with a fresh 12-byte nonce per write. Enabling recovery converts existing vaults to version 2, which encrypts entries and the random cloud credential using a random data key and wraps that key separately for the passcode and recovery key. The username is a visible label outside the encrypted content. A passcode reset rewraps the data key and preserves saved entries and the cloud credential.

[`app.js`](src/app.js) owns the editor, navigation, timeline, encrypted backup flow, and persistence. [`sample.js`](src/sample.js) is the fictional notebook shown before a vault is created.

[`calendar.js`](src/calendar.js) groups entries by ISO day in one pass and builds a Monday-first month grid. It uses UTC for date arithmetic so navigation does not depend on daylight-saving transitions. **Today** follows the device’s local date.

[`notebook.js`](src/notebook.js) groups moods and people in maps, calculates a date-based writing streak, and ranks local matches against chat questions. [`ambient.js`](src/ambient.js) records in browser memory for at most 60 seconds. English transcription requires the browser’s on-device speech API and may need a language pack. There is no cloud transcription fallback. You can still record, play back or download audio, and type notes. Leaving the recorder stops and clears the unsaved recording. Reminders run only while the notebook is open.

[`assistant.js`](src/assistant.js) uses the [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) with a fresh session per request. A first request on compatible desktop Chrome may download the model. Chromium test implementations that echo prompts are rejected. Other browsers have human-written prompts and can use the cloud provider if the site operator has configured it. **Generate suggestion** sends only the selected task and the assistant field, and only when the Cloud AI switch is on.

## Limits

This is a small personal journal, not an audited password manager. There’s one local notebook per browser profile, no sync, and no background microphone access. Recovery requires a key created before losing the passcode, and either the browser’s encrypted vault or a backup made after you enabled that key. A readable JSON export or clipboard copy is not encrypted and cannot restore a vault. A weak passcode can be guessed offline. Nothing protects plaintext in an unlocked tab from someone with device access, a malicious extension, or untrusted code running on the same origin. The archive is capped at 500 entries and 2.5 MB before encryption.

## Verification

Tests cover entry validation, ranking, encryption and recovery, date boundaries, and the model adapter. Run `deno test --allow-env tests/cloud-edge.test.ts` to test cloud authentication, quotas, and request forwarding with mock providers. Desktop and mobile Chromium smoke tests exercise the sign-in, calendar, editor, locking, and backup flows.
