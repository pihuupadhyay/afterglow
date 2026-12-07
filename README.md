# Stillroom

A local journal for the things you want to remember. [Open the live demo](https://pihuupadhyay.github.io/stillroom/).

![Stillroom’s timeline and writing page](docs/journal.png)

[Sign-in](docs/sign-in.png) · [Calendar](docs/calendar.png) · [Mobile journal](docs/phone.png) · [Threads](docs/threads.png)

Select **Explore sample** to look around without signing in. Try **Threads** while “The light above the sink” is selected, or open **Calendar** and pick another day. To keep your own entries, create a vault from the sign-in screen. The sample is never copied into the vault.

## Run it

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>. No install or build. Use HTTPS or localhost for Web Crypto. Run the tests with Node.js 20 or later: `node --test tests/*.test.cjs`.

## What it does

- Write, edit, search, and delete entries on a date-based timeline. Add your own mood and tags.
- Use **Today** for a quick entry or choose any day in the calendar. Days with entries have dots; you can keep more than one entry on a date. Arrow keys move between days and Page Up/Down changes month.
- The editor keeps date, mood, and tags under **Entry details**. On phones, use **Browse entries** to open the index without losing space on the writing page.
- Open **Writing assistant** to draft from notes, lightly polish a passage, or ask for starter questions. Suggestions never modify or save text unless you choose to use them.
- Follow an entry’s matching tags and shared words in **Threads**. No sentiment inference or remote AI.
- Sign in with a passphrase for this browser’s vault; this is not an online account. Export encrypted backups and restore one in a browser without an existing Stillroom vault.
- The sign-in illustration is drawn in SVG, with CSS-only motion. Use **Pause motion** in the footer, or enable reduced motion in your device settings.

## How it works

[`threads.js`](src/threads.js) indexes tags and normalized words in separate maps of posting sets. A candidate needs one shared tag or two nontrivial shared words. Ranking weights tag Jaccard similarity at 76% and word Jaccard similarity at 24%. The interface explains each match rather than displaying a made-up “insight.” Index construction is linear in normalized input and postings, plus topic sorting. A lookup walks postings for the selected page, ranks candidates, and returns the top matches; it does not compare every pair of pages.

[`vault.js`](src/vault.js) uses Web Crypto: PBKDF2-SHA-256 with a 16-byte random salt and 600,000 iterations, then AES-256-GCM with a fresh 12-byte nonce per write. The browser stores a versioned authenticated ciphertext envelope. The UI does not save the passphrase or the decryption key. The key is held in memory while unlocked and the app drops its reference when locked.

[`app.js`](src/app.js) owns the editor, navigation, timeline, encrypted backup flow, and persistence. [`sample.js`](src/sample.js) is the fictional notebook shown before a vault is created.

[`calendar.js`](src/calendar.js) groups entries by ISO day in one pass and builds a Monday-first month grid. It uses UTC for date arithmetic so navigation does not depend on daylight-saving transitions. **Today** follows the device’s local date.

[`assistant.js`](src/assistant.js) uses the [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) with a fresh on-device model session per request. It receives only the notes in the assistant field, not the passphrase, moods, tags, or other entries. A first request on compatible desktop Chrome may download the model. Unsupported browsers and mobile devices still have a set of human-written prompts; these are labeled, not presented as AI output.

## Limits

This is a small personal journal, not an audited password manager. It has no recovery, synchronization, or background microphone access. Clear site data and the local copy is gone; keep an encrypted backup somewhere safe. A weak passphrase can be guessed offline. Nothing protects plaintext in an unlocked tab from someone with device access, a malicious extension, or untrusted code running on the same origin. The archive is capped at 500 entries and 2.5 MB before encryption.

## Verification

Tests cover entry validation, ranking, encryption, date boundaries, and the model adapter. Desktop and mobile Chromium smoke tests exercise the sign-in, calendar, editor, locking, and backup flows. Model requests can be tested with a stand-in for the browser API when the real on-device model isn’t available.
