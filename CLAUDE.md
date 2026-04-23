# Project Context for Claude

This is a Next.js frontend for a self-hosted Grok-compatible AI interface (`grok-chat-frontend`). It provides a polished UI for chat completions, image generation/editing, and video generation by proxying requests to a backend.

## Design Context

### Users
Self-hosters, developers, and technical teams running their own `grok2api` or compatible backend. Primary context is rapid interface testing, multimodal request execution (chat, image generation/editing, video generation), and viewing raw responses. They value privacy, control, one-screen access to all capabilities, clear status feedback for async tasks, and a professional yet distinctive tool-like experience.

### Brand Personality
**Maximal Truth + Wit** — clear, credible, intellectually sharp, and occasionally clever. The interface should feel direct, trustworthy, and imbued with Grok's rebellious personality. Evoke confidence and delight through purposeful design rather than excessive decoration. Professional operability first, wit in the details.

### Aesthetic Direction
**Bold & Distinctive** with warm-neutral base + high-contrast orange accents (building on existing direction), evoking a premium "console workbench" that feels powerful and intentional. Dark-leaning theme suitable for focused technical work. Strong typography, refined spatial rhythm, purposeful interactions, and unique details. Avoid all AI slop patterns, neon cyberpunk, glassmorphism, generic cards, side-stripes, and template dashboards. Make it memorable and true to the "truth + wit" ethos.

### Design Principles
- All key capabilities (chat/image/video) must be immediately accessible in one screen with clear hierarchy.
- Show executable actions first, then expose raw responses and details progressively.
- Visual hierarchy through typography contrast, varied spacing, and purposeful color (especially orange accents) — never decorative effects.
- Every async task must have crystal-clear progress, status, and error states with delightful feedback.
- Design must feel *crafted*: bold where it counts, restrained everywhere else. No generic frontend tropes.
- Every detail should reinforce "this is a serious tool built by someone who cares about truth and craft."

---

## Architecture Notes
- Password-protected login
- Server-side API proxying (no client exposure of backend keys)
- Tabs for Chat / Image / Video
- Streaming responses, medium-zoom image previews, video polling
- Custom UI components with recent polish (hover states, progress indicators, unified dropdowns)

Use the **Impeccable** design principles above for all UI work. Prioritize production-grade, distinctive interfaces that avoid generic AI aesthetics.

Current date: 2026-04-23