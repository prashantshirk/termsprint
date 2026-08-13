# TermSprint Design Brainstorm

## Approach 1 — Carbon Console

**Theme Name:** Carbon Console

**Very Brief Intro:** A dark, editorial terminal arena with amber status lights and warm paper-like panels, balancing operational seriousness with game-show tension.

**Probability:** 0.04

## Approach 2 — Signal Garden

**Theme Name:** Signal Garden

**Very Brief Intro:** A light, tactile learning space where command cards, soft green surfaces, and coral warnings make Linux practice feel approachable rather than intimidating.

**Probability:** 0.07

## Approach 3 — Monochrome Flight Deck

**Theme Name:** Monochrome Flight Deck

**Very Brief Intro:** A high-contrast black-and-white operations interface with sharp red timing signals, inspired by cockpit instruments and mission-control dashboards.

**Probability:** 0.03

## Chosen Approach — Carbon Console

### Design Movement

**Neo-editorial industrial interface**, combining command-line utility with the disciplined visual language of a 1970s operations room: monospaced readouts, warm amber indicators, hard dividers, and dense but calm information hierarchy.

### Core Principles

1. **Mission-first composition:** the task is always the hero, positioned as a physical briefing sheet beside the live terminal.
2. **Earned contrast:** near-black surfaces create focus; amber and mint are reserved for live status, success, and action.
3. **Instrument precision:** hard-edged panels, ruled lines, aligned numbers, and visible system metadata make the game feel trustworthy.
4. **Quiet tension:** animation should suggest an active machine, not a flashy arcade; timer pulses and terminal cursor movement carry the drama.

### Color Philosophy

The palette treats the terminal as a **night-shift control room**: soot black reduces visual noise, bone white reads like printed documentation, amber signals the active mission, and oxidized mint communicates verified system state. The ownable signature color is **Forge Amber** `#F5A524`, used sparingly for timers, mission labels, and primary actions.

### Layout Paradigm

An asymmetric three-zone command layout: a narrow left rail for brand and run context, a wide central briefing/terminal column, and a slim right rail for score telemetry and leaderboard. On mobile the rails become stacked strips while the terminal remains the visual anchor. Avoid a centered marketing hero; the interface should feel like a tool already in use.

### Signature Elements

1. **Mission docket:** a slightly off-white brief card with a vertical amber file tab and an uppercase mission identifier.
2. **Telemetry rail:** large time and score digits with small labels, separated by hairline rules like an instrument panel.
3. **Cursor line:** a mint terminal cursor plus a faint amber scan-line motif that appears only during active play.

### Interaction Philosophy

Every interaction should feel like an explicit command. Buttons use direct verbs such as **Run mission**, **Reveal hint**, and **Abandon run**. Keyboard actions are immediate; decorative motion never delays input. Success is acknowledged with a crisp state change and a short mechanical confirmation rather than confetti.

### Animation

Use 160–220ms ease-out transitions for buttons and panels. The timer uses a low-amplitude pulse under 20 seconds, switching to a firmer amber-red signal under 10 seconds. Mission cards enter with a short horizontal slide from the docket edge. Terminal output appears line-by-line only for mission events, never for every keystroke. Respect reduced-motion preferences.

### Typography System

Use **Space Grotesk** for UI labels and display headings, with **IBM Plex Mono** for commands, scores, timestamps, and all terminal content. Headlines use tight uppercase tracking with one oversized word or number; body copy uses relaxed 15–16px sans-serif; terminal text stays 14–15px with generous line height.

### Brand Essence

**Positioning:** A fast, honest Linux practice arena for students who learn best by doing commands under pressure.

**Personality:** precise, gritty, encouraging.

### Brand Voice

Headlines are terse and operational. CTAs are verbs. Microcopy explains the consequence of an action without sounding patronizing.

Example lines:

> **Turn the prompt into progress.**

> **Your filesystem is waiting. Make the next command count.**

### Wordmark & Logo

The mark is a bold amber **terminal prompt glyph**: a chevron-like `>` fused with a small square cursor, drawn as a compact geometric symbol with no wordmark inside the icon. The wordmark uses Space Grotesk Heavy with a custom notch cut into the `T` crossbar, while the icon remains the primary recognizable asset.

### Signature Brand Color

**Forge Amber — `#F5A524`**

It reads as a live console indicator against soot black, feels tactile rather than synthetic, and gives the game a memorable identity without relying on generic neon gradients.

---

## Style Decisions

- The interface is a working console, not a landing page.
- No purple gradients, no generic rounded-card dashboard, and no fabricated reviews or testimonials.
- Use generated artwork only for the brand mark and subtle decorative texture; the playable terminal remains crisp, readable, and code-driven.
