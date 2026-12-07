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
- The editor keeps date, mood, and tags under **Entry details**. Use **Browse entries** on any screen to collapse or expand the index.
- Open **AI edit** to draft from notes, lightly polish a passage, or ask for starter questions. Suggestions never modify or save text unless you choose to use them.
- Follow an entry’s matching tags and shared words in **Threads**. No sentiment inference or remote AI.
- Sign in with a passphrase for this browser’s vault. Turn on a recovery key under **Vault settings** so you can reset that passphrase later, and back up the encrypted journal independently.
- Optional Google sign-in and Cloudflare Workers AI editing use a [separate cloud connection](docs/cloud-setup.md). Turn on the **Cloud AI** switch once per Google session; switch it off anytime. Google never holds the key to the local vault.
- The sign-in illustration is drawn in SVG, with CSS-only motion. Use **Pause motion** in the footer, or enable reduced motion in your device settings.

## How it works

[`threads.js`](src/threads.js) indexes tags and normalized words in separate maps of posting sets. A candidate needs one shared tag or two nontrivial shared words. Ranking weights tag Jaccard similarity at 76% and word Jaccard similarity at 24%. The interface explains each match rather than displaying a made-up “insight.” Index construction is linear in normalized input and postings, plus topic sorting. A lookup walks postings for the selected page, ranks candidates, and returns the top matches; it does not compare every pair of pages.

[`vault.js`](src/vault.js) uses Web Crypto: PBKDF2-SHA-256 with a 16-byte random salt and 600,000 iterations, and AES-256-GCM with a fresh 12-byte nonce per write. Enabling recovery converts existing vaults to version 2, which encrypts entries using a random data key and wraps that key separately for the passphrase and the random recovery key. The browser stores only the encrypted envelope. A passphrase reset with a recovery key rewraps the data key and preserves saved entries.

[`app.js`](src/app.js) owns the editor, navigation, timeline, encrypted backup flow, and persistence. [`sample.js`](src/sample.js) is the fictional notebook shown before a vault is created.

[`calendar.js`](src/calendar.js) groups entries by ISO day in one pass and builds a Monday-first month grid. It uses UTC for date arithmetic so navigation does not depend on daylight-saving transitions. **Today** follows the device’s local date.

[`assistant.js`](src/assistant.js) uses the [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) with a fresh session per request. A first request on compatible desktop Chrome may download the model. Chromium test implementations that echo prompts are rejected. Other browsers have human-written prompts and can use the cloud provider if the site operator has configured it. **Generate suggestion** sends only the selected task and the assistant field, and only when the Cloud AI switch is on.

## Limits

This is a small personal journal, not an audited password manager. It has no sync or background microphone access. Recovery requires a key created before losing the passphrase, and either the browser’s encrypted vault or a backup made after you enabled that key. Keep the backup and the recovery key separately. A weak passphrase can be guessed offline. Nothing protects plaintext in an unlocked tab from someone with device access, a malicious extension, or untrusted code running on the same origin. The archive is capped at 500 entries and 2.5 MB before encryption.

## Verification

Tests cover entry validation, ranking, encryption and recovery, date boundaries, and the model adapter. Run `deno test --allow-env tests/cloud-edge.test.ts` to test cloud authentication, quotas, and request forwarding with mock providers. Desktop and mobile Chromium smoke tests exercise the sign-in, calendar, editor, locking, and backup flows.
