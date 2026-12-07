# Stillroom

A local journal for the things you want to remember. [Open the live demo](https://pihuupadhyay.github.io/stillroom/).

![Stillroom’s timeline and writing page](docs/journal.png)

[Mobile screenshot](docs/phone.png) · [Threads screenshot](docs/threads.png)

Open the fictional notebook first. Try **Threads** while “The light above the sink” is selected: a recipe and an old postcard show up for different reasons. To start fresh, choose **Private vault**. The sample is separate; it is never copied into the vault.

## Run it

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>. No install or build. Use HTTPS or localhost for Web Crypto. Run the tests with Node.js 20 or later: `node --test tests/*.test.cjs`.

## What it does

- Write, edit, search, and delete entries on a date-based timeline. Add your own mood and tags.
- Follow an entry’s matching tags and shared words in **Threads**. No sentiment inference or remote AI.
- Create a passphrase-protected local vault. Export encrypted backups and restore one in a browser without an existing Stillroom vault.

## How it works

[`threads.js`](src/threads.js) indexes tags and normalized words in separate maps of posting sets. A candidate needs one shared tag or two nontrivial shared words. Ranking weights tag Jaccard similarity at 76% and word Jaccard similarity at 24%. The interface explains each match rather than displaying a made-up “insight.” Index construction is linear in normalized input and postings, plus topic sorting. A lookup walks postings for the selected page, ranks candidates, and returns the top matches; it does not compare every pair of pages.

[`vault.js`](src/vault.js) uses Web Crypto: PBKDF2-SHA-256 with a 16-byte random salt and 600,000 iterations, then AES-256-GCM with a fresh 12-byte nonce per write. The browser stores a versioned authenticated ciphertext envelope. The UI does not save the passphrase or the decryption key. The key is held in memory while unlocked and the app drops its reference when locked.

[`app.js`](src/app.js) owns the editor, navigation, timeline, encrypted backup flow, and persistence. [`sample.js`](src/sample.js) is the fictional notebook shown before a vault is created.

## Limits

This is a small personal journal, not an audited password manager. It has no recovery, synchronization, or background microphone access. Clear site data and the local copy is gone; keep an encrypted backup somewhere safe. A weak passphrase can be guessed offline. Nothing protects plaintext in an unlocked tab from someone with device access, a malicious extension, or untrusted code running on the same origin. The archive is capped at 500 entries and 2.5 MB before encryption.

## Verification

Tests cover entry validation, accent-insensitive search, related-entry ranking, encryption, wrong passphrases, tampering, and fresh nonces. Desktop and mobile Chromium smoke tests walk through writing a new entry, locking and unlocking, deleting, exporting, and restoring into a fresh browser context.
