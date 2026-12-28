# Project memory

## Product intent & audience

- **דיור מהיר לעובדים** — a Hebrew B2B operations platform (ERP/CRM style) for workforce corporations to manage foreign worker housing: create requests, compare offers, close deals with digital documentation.
- Two user types: corporations (PIN login, see only their own data) and an Admin (separate PIN) who sees the internal apartment pool, distributed requests, and closed internal/brokered deals. External offers stay private to their corporation.
- Not a marketing site — every screen starts on an actionable working view.

## Brand personality & voice

- Dry, utilitarian, operational Hebrew. Clear functional labels (e.g. "פניות סגורות", "כספת דיגיטלית"), no taglines or promotional copy.
- Privacy-sensitive: corporation identity/phone is never shown to brokers; the distribution prompt states anonymity explicitly.

## Visual design & UX direction

- Strict RTL: `dir="rtl"`, Hebrew-first, Heebo or Assistant font.
- Anti-generic constraints: no gradients, glassmorphism, heavy shadows, pill cards, hero banners, illustrations, or decorative animations.
- Surfaces: #F8F9FA background, #FFFFFF panels, 1px #E2E8F0 borders, 4–6px corner radius, high-density tables, one muted accent (#1E3A5F slate blue).
- Patterns: side-by-side offer comparison cards plus a sortable summary table (source tag, address, price, distance, rooms/beds, freshness, action). Status badges: amber freshness badge, subtle "חיצוני" tag.
- Tables scroll horizontally on mobile without breaking RTL alignment.
- Avoid: multi-step wizards, settings menus, chat widgets.

## Decisions, constraints & rationale

- Stack: Vite + React + Tailwind, lucide-react icons only, `@/` path alias; no extra UI/icon packages (per global instructions in `.bolt/prompt`).
- Simple 4-table schema: `Corporations`, `Requests`, `Offers`, `Deals_Documents` — deliberately minimal to prevent bugs. No external APIs.
- Auth: fixed PIN codes only (seeded demo corporations + admin); strict per-corporation data isolation. Never expose PIN values in code or memory.
- Requests default to private (`is_distributed: false`); distribution is an explicit confirm modal after save.
- 72-hour freshness rule: stale offers are kept visible, only badged — never deleted.
- External offers get only 4 fields (address, price w/ budget toggle, rooms/beds, notes).
- Closing a deal locks price/date/notes, sets `is_selected`, moves request to closed tab, and opens a deal summary with a "כספת דיגיטלית" file upload area (contracts, check photos, guarantees).
- Deal-close flow lives in the dashboard via handler callbacks (create returns the request to trigger the distribution prompt) — not cross-component events.
- Known limitation: uploaded files stored with the deal record; large files (multi-MB) may be slow — candidate for dedicated file storage later.

## Open questions & assumptions

- File uploads currently stored inline with deal records; assume acceptable at small scale.
- Assumes PIN-only auth remains sufficient; no SMS/email/OTP flows are planned.
- Broker side of distribution is represented only as anonymity/flagging — no broker-facing interface exists yet.
- Seeded Hebrew mock cities (פתח תקווה, ראשון לציון, יבנה, עכו) are test data; real data ingestion path undefined.