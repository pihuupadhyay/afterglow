# Afterglow

![Afterglow’s Today workspace in Night mode, showing quick journaling, writing prompts, and a photo matched to a sample memory](docs/snapshot.png)

**[Open the live demo →](https://pihuupadhyay.github.io/afterglow/)**

## About the project

Afterglow is a local-first journal for writing about your day and finding connections across earlier entries. The frontend is built with HTML, CSS, and JavaScript and served by GitHub Pages. A personal notebook uses a username and passcode on this browser, not an email account.

Choose **Explore sample** to try a fictional notebook without signing in, or **Sign up** to create an encrypted vault. The sample is never copied into your notebook. Afterglow was previously named Stillroom; existing vaults and board preferences still work on the same GitHub Pages origin.

## ✦ AI & Cloud

The **Writing assistant** can draft a short passage from notes, lightly edit an excerpt, or suggest questions to help you start. Suggestions are previews: they never replace or save your writing automatically.

| Option | How it works |
| --- | --- |
| **On-device AI** | [`assistant.js`](src/assistant.js) uses the [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) on compatible browsers and creates a fresh model session for each request. Chrome may need to download the model first. If the model isn’t available, the built-in writing prompts still work. |
| **Opt-in Cloud AI** | [`cloud.js`](src/cloud.js) sends the selected task and the excerpt in the assistant field to a [Supabase Edge Function](supabase/functions/stillroom-edit/handler.ts) only when you enable Cloud AI and click **Generate suggestion**. The function validates requests, applies daily quotas, and calls **Cloudflare Workers AI** for inference. |

**The cloud assistant is not journal sync.** Your username, passcode, recovery key, and full vault are not sent to the cloud editor. Private cloud sessions use a separate, randomly generated service credential stored inside the encrypted vault. Cloudflare credentials and the Supabase service-role key stay server-side; the static site contains only the Supabase URL and publishable key.

The public sample has a separate pool of 20 cloud edits per day and a 700-character excerpt limit. Private notebooks have their own limits. See [Cloud AI setup and data flow](docs/cloud-setup.md) and the [privacy page](https://pihuupadhyay.github.io/afterglow/privacy.html) for details.

**Journal chat is local retrieval, not cloud AI.** It ranks saved passages by person, topic, or date and links back to the source. **Threads** uses shared tags and words and shows why entries matched. **Insights** summarizes writing activity and the moods you logged; it does not infer your mood.

## Features

- **Today:** Capture a quick memory, cycle through writing prompts, review recent entries, and rearrange dashboard cards by drag or keyboard controls. Memory Cover matches the latest entry to a credited photo on-device without sending text to a photo service.
- **Journal, Timeline & Calendar:** Write, edit, and delete entries, add a date, mood, tags, and people, or browse entries by month and day. The calendar supports multiple entries per day and keyboard navigation.
- **People & Insights:** Find entries by names you add or confirm. Review writing streaks, word counts, recurring topics, and self-rated moods.
- **Reminders & ambient memory:** Set a local writing reminder that runs while the notebook is open, with optional browser notifications. Record up to a minute with consent, play back or download the audio, and use on-device transcription where supported.
- **Encrypted vault:** Lock your notebook, download encrypted backups, and set up a recovery key. You can also export readable JSON; unlike an encrypted backup, that export is not suitable for restoring the vault.
- **Appearance:** Day, Night, and System modes, a collapsible sidebar, holographic waves, and a letter-by-letter opening animation. **Pause motion** and reduced-motion preferences turn animations off.

## Implementation

- [`vault.js`](src/vault.js) uses Web Crypto with PBKDF2-SHA-256 (600,000 iterations) and AES-256-GCM with a fresh nonce per write. A recovery-enabled vault wraps its data key separately for the passcode and recovery key. Recovery requires a key created before the passcode was lost and a compatible vault or backup.
- [`threads.js`](src/threads.js) indexes normalized words and tags. A related entry needs one shared tag or two nontrivial shared words; ranking favors tag overlap and reports the matching terms.
- [`calendar.js`](src/calendar.js) groups entries by ISO date and uses UTC for date arithmetic, while **Today** follows the device’s local date. [`notebook.js`](src/notebook.js) handles local retrieval and insights; [`ambient.js`](src/ambient.js) manages recordings and optional on-device transcription.

The vault is not an audited password manager. There is no sync, server-side passcode recovery, or background microphone access. Keep an encrypted backup and store the recovery key separately.

## Run locally

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The frontend requires no install or build. Use HTTPS or localhost for Web Crypto.

- **Core tests:** `node --test tests/*.test.cjs` (Node.js 20+)
- **Cloud adapter tests:** `deno test --allow-env tests/cloud-edge.test.ts` (mock auth, quotas, and model provider)

## Design credits

The look draws on [Isobel Baker’s Figma Community agency template](https://www.figma.com/community/file/1606961616113225360/free-digital-agency-website-template-7-screens-light-dark-mode-colour-variables-for-figma), with recolored 3D clay icons by [Vijay Verma](https://www.figma.com/community/file/1030350068466019692/3dicons-open-source-3d-icon-library). See [Art credits](https://pihuupadhyay.github.io/afterglow/credits.html) for the photo sources, icons, and licenses.
