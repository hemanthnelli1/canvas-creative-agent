# Canvas — Product engineering write-up
**Nelli Hemanth | GoStudio.ai internship assignment**

### The problem
Creative tools often ask users to decide the model, format and settings before they know what they want. I focused on the moment between an idea and its first useful visual. The user should be able to describe an outcome in ordinary words and stay in the same conversation while they improve it.

### Version 1 — what I prioritised
- **Natural-language brief, image/video results.** The fal Agent SDK chooses the generation tools so the user doesn't have to.
- **Progress and checkpoints.** The agent shows work as it happens and asks for clarification or approval when necessary; the user doesn't have to guess if a task is still running.
- **References and iteration.** Upload an image/video, attach a URL, or refine an earlier artifact rather than start over.
- **History and contact sheet.** Reopen a brief locally and find its results together. Recovery uses the existing response ID instead of repeating a paid task.

### Version 2 — what comes next
1. Authentication, spending caps and per-user permissions: makes a public workspace safe.
2. Durable server-side history and background jobs: continue across devices, even after closing a tab.
3. Artifact refresh/export: keep useful creations accessible beyond temporary URLs.
4. Model/cost controls and reusable recipes: give frequent creators more control without burdening first-time users.

### Build decisions and trade-offs
I kept the experience small: one brief, one thread and a contact sheet. React and Express share a TypeScript snapshot contract; one local process serves the app and the API. The server keeps the key private. The SDK returns complete snapshots, so the UI replaces state instead of concatenating text. Local storage avoids setting up a database but is not a substitute for user accounts and durable persistence. A public deployment would need those protections first.

### What I learned
The hard part of an agent UI is not calling a model; it's representing its changing state correctly. A response ID is the recovery handle, a conversation ID is the context, and an artifact ID is a reusable result. Persisting the command key before sending also matters because a flaky network should not create a second paid task.

### Validation
The app builds against the pinned alpha SDK, passes five contract tests and a fixture-based browser flow; **real image/video generation still needs an AGENT-enabled fal key and credits for end-to-end verification.** No simulated generation is shown to users.
