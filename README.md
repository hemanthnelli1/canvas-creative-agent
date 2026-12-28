# Canvas — a creative workspace

Product Engineering Intern assignment • Nelli Hemanth

Canvas is a small, conversation-first studio for turning a brief into an image or short clip. Built around the actual fal Agent SDK, not a direct image-model wrapper.

## Version 1 — shipped in this prototype

- **Chat to create:** prompt, image or video result, live response snapshots and progress from the agent.
- **Reference and refine:** attach local photos/videos, HTTPS media URLs, or an earlier artifact from the same thread.
- **Ask before spending:** display the agent's questions and approval checkpoints, then continue the same response.
- **Contact sheet:** collect the thread's results, open original media and reuse them in another turn.
- **Resume work:** browser-local history, follow-up conversation IDs, response reconnect and retry using persisted command IDs.
- **Graceful failure:** configuration, upload, provider errors and cancellation feedback. Responsive local single-user workspace.

## Version 2 — in priority order

1. **Authentication, per-user state and spending caps** — enables safe shared/public access and prevents someone else using the API balance.
2. **Durable jobs and history** — server-side database and background observation so a user can resume across devices and interrupted sessions.
3. **Asset URL refresh and export** — retrieve expired artifacts, batch-download work and make it portable.
4. **Model and cost controls** — let advanced creators choose speed, quality and budget instead of relying entirely on the agent.
5. **Reusable workflows** — save a successful brief and reference recipe for campaigns with consistent visual direction.

## Run locally

Requirements: Node.js **22.22+**, npm, and a fal account.

### Windows quick start

Extract the ZIP into a folder on your Desktop. Double-click **START-CANVAS.cmd**. This opens `.env` in Notepad on the first run. Add the key, save and close the file. The script installs the pinned dependencies, starts the app and opens your browser.

### Manual setup (Windows / macOS / Linux)

```bash
npm ci
```

Copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`; macOS/Linux: `cp .env.example .env`).
Visit [fal dashboard keys](https://fal.ai/dashboard/keys), create a key with the **AGENT** permission preset, and set:

```dotenv
FAL_KEY=your_agent_key_here
PORT=3000
```

Add a small balance if necessary. The app does not purchase credits. Generation and uploaded media may be billable. Keep the actual key private; it is never bundled into the frontend.

```bash
npm run dev
```

Open **http://localhost:3000**. Type a prompt or choose a starter brief, review any approval request, and watch for the result. Upload/URL references go to fal. Enter sends, Shift+Enter inserts a newline.

To run a production build locally:

```bash
npm run build
npm start
npm test
```

This build intentionally listens on loopback only. Do not expose it publicly or tunnel it as-is: it has no multi-user authentication, and all requests run under your fal account. A deployed version needs authentication, rate limiting, authorization over response IDs, and budget enforcement.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `FAL_KEY` | Yes, for real generation and uploads | Server-side fal API key with AGENT permission |
| `PORT` | No (3000) | Local port |

No database is required. Browser localStorage saves the text, snapshots, attachment URLs, remote IDs and pending command IDs. Removing a local brief does not delete its fal assets or conversations.

## Architecture

```
React / TypeScript
  └─ POST /api/generate (NDJSON snapshots)
       └─ Express server
            ├─ fal Agent SDK responses.create → responses.stream
            ├─ responses.answer → responses.stream
            ├─ responses.cancel → responses.stream
            └─ fal storage upload → HTTPS reference URL
```

- `src/main.tsx`: workspace, conversation state, composer, progress, clarifications and media.
- `src/types.ts`: shared command/snapshot shape.
- `src/data.ts`: browser persistence, terminal state, NDJSON parser.
- `server/agent.ts`: native SDK input parts, configuration and explicit snapshot mapping.
- `server/index.ts`: local HTTP endpoints, file upload limits and streaming.
- `tests/agent.test.ts`: offline contract/unit tests. Fixtures are tests only; the app never serves fake generation results.
- `WRITEUP.md`: one-page product decision memo.

### Key design decisions

I used Vite + Express rather than a larger full-stack framework because one process serves the UI and streaming API, making the prototype easier to run and explain. The agent owns model selection. A review checkpoint can surface approval from the SDK, while the app also discloses potential charges. A created response ID is immediately persisted. Subsequent snapshots replace previous text instead of appending it. If a connection stops, reconnect to that ID; if submission acceptance was lost, retry the persisted body and idempotency key rather than silently creating a second paid request.

The UI intentionally looks like an editorial workspace: brief list, conversation, contact sheet. Empty state starter prompts are suggestions, not sample outputs. All displayed generated media must come from fal responses.

## Testing and known limitations

- Offline unit tests cover request mapping, reference inputs, response serialization and error redaction.
- Production build type-checks and bundles the UI. Browser smoke checks passed on desktop and mobile. An intercepted, explicitly synthetic API fixture verified clarification, media rendering, refinement and local history reload without spending credits.
- No paid fal generation was performed in the development environment because it did not have a configured key. **Run a real image generation and follow-up before submitting.** Test video if credit permits.
- Artifact URLs are displayed as returned; some may expire. Save originals before expiry. A file's MIME type is checked and capped at 25 MB; this is designed for local trusted users.
- A cross-origin download may open in the browser rather than download directly; the original link is provided.
- Local history is not encrypted, so do not use confidential media on a shared computer. Uploads are sent to fal.
- No live deployment is included; public access requires additional authentication and billing safeguards.

## Demo checklist

1. Configure the fal key and credits. Start Canvas.
2. Submit the ceramic mug starter. Approve the generation if asked.
3. Observe real operation progress, then verify an image appears in the conversation and contact sheet.
4. Click Refine, ask for a warmer light direction, and finish the follow-up.
5. Reload and reopen the brief. Add a URL/upload and test a clarification or cancellation if available.
6. Test a short video if credit permits.

## Publish your repository

A local Git repository is prepared. From the project directory use GitHub Desktop's **Add Local Repository** → **Publish repository**, or after authenticating the GitHub CLI:

```bash
gh auth login
gh repo create canvas-creative-agent --public --source=. --remote=origin --push
```

Do not commit `.env`, credentials, uploaded media or `node_modules`. Verify that the repository opens in a signed-out browser before emailing it to careers@email.gostudio.ai.

## SDK references

Verified against fal's documentation and the installed TypeScript declarations:

- [Quickstart](https://fal.ai/docs/documentation/agent/sdk/quickstart)
- [Responses and recovery](https://fal.ai/docs/documentation/agent/sdk/responses)
- [Questions and approvals](https://fal.ai/docs/documentation/agent/sdk/inputs)
- [Media](https://fal.ai/docs/documentation/agent/sdk/media)

Pinned SDK: `@fal-ai/client@1.11.0-alpha.4`. Alpha interfaces may change.
