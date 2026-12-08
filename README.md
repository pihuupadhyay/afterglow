# Afterglow

![Afterglow’s Today workspace in Night mode, showing quick journaling, writing prompts, and a photo matched to a sample memory](docs/snapshot.png)

**[Open the live demo →](https://pihuupadhyay.github.io/afterglow/)**

## An AI-integrated journal

**Afterglow helps you turn rough notes into journal entries, get unstuck with a prompt, and revisit the people and moments you wrote about.** Try **Explore sample** without an account, or create a private notebook with a username and passcode.

## ✦ AI & Cloud

> **AI helps with the writing. You decide what to share and what to keep.**

The writing assistant can **draft from notes**, **polish an excerpt**, or **suggest questions** to get you started. A suggestion only changes your draft if you apply it. Saving is a separate step.

**On-device AI:** On compatible browsers, the [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) runs the writing model on your device. Chrome may need to download the model before the first use.

**Cloud AI:** After you opt in and click **Generate suggestion**, only the chosen task and the text in the assistant field are sent. The Supabase Edge Function validates the request and checks its quota; **Cloudflare Workers AI** generates the suggestion. Service keys stay on the server.

`Selected excerpt → Supabase Edge Function → Cloudflare Workers AI → Suggestion preview`

Cloud editing is not cloud storage. Your notebook, passcode, and recovery key aren’t uploaded. The sample has a separate shared allowance so you can try cloud editing with fictional text. See the [cloud setup guide](docs/cloud-setup.md) for configuration, quotas, and data flow.

## What you can do

**Capture the day.** Jot down a quick memory, start from a writing prompt, or record a short audio note. Add a mood, tags, and people to an entry. Set a reminder for your next writing session.

**Find what stayed with you.** Browse days in Calendar or months in Timeline. Follow recurring topics in Threads, revisit people by name, or ask Journal Chat to pull up matching passages on your device. Insights shows writing streaks, word counts, and the moods you logged.

**Make it yours.** Rearrange the Today board and see a photo matched to your latest entry’s theme. Switch between Day, Night, and System themes, collapse the sidebar, or pause animations.

**Keep it private.** Entries are encrypted in your browser with Web Crypto. You can lock the notebook, download an encrypted backup, set up a recovery key, or export readable JSON to take your writing elsewhere. There’s no notebook sync or server-side passcode reset.

## Run locally

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The frontend requires no install or build. Use HTTPS or localhost for Web Crypto.

- **Core tests:** `node --test tests/*.test.cjs` (Node.js 20+)
- **Cloud adapter tests:** `deno test --allow-env tests/cloud-edge.test.ts` (mock auth, quotas, and model provider)
