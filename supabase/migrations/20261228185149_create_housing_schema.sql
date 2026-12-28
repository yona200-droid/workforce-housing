/*
# Workforce Housing Platform — Core Schema (4 tables + seed data)

1. Plain-English explanation
This creates the database for "דיור מהיר לעובדים" — a B2B tool where corporations
manage housing requests for foreign workers, compare housing offers, and close deals.
It also seeds two demo corporations and realistic Hebrew data so the app is usable
immediately on first load.

2. New Tables
- `corporations`: company accounts that log in with a fixed PIN
  (id, name, pin_code unique, created_at).
- `requests`: a housing request from a corporation
  (city, beds_needed, move_in_date, budget_mode 'per_bed'|'total', budget_amount,
  is_distributed whether shared with brokers, status 'open'|'closed', created_at).
- `offers`: a housing offer on a request, internal or external
  (address_or_area, price, budget_mode, rooms, beds, distance_km, terms_notes,
  updated_at used for the 72-hour freshness rule, is_selected).
- `deals_documents`: a closed deal with its digital vault
  (final_price, final_move_in_date, notes, file_urls text array of uploaded
  contracts/photos, closed_at).

3. Security
- RLS is ENABLED on all four tables.
- Login is a fixed PIN (no Supabase user accounts), so all rows are intentionally
  reachable by the anon role; corporation-level isolation (only seeing your own
  requests/offers/deals) is enforced in the application layer by filtering on
  corporation_id, and admin-only data (external offers) is never rendered.
  USING (true) policies below are therefore intentional, not an oversight.
- Full SELECT/INSERT/UPDATE/DELETE grants to anon + authenticated for CRUD.

4. Seed data
- Two corporations: "תעשיות אלפא בע״מ" (PIN 1234), "מפעלי בתא בע״מ" (PIN 2345).
- Requests in פתח תקווה, ראשון לציון, יבנה, עכו with mixed distribution states,
  one already-closed request with a closed deal.
- Offers with varied updated_at values, including one older than 72 hours so the
  freshness badge is visible immediately.
*/

CREATE TABLE IF NOT EXISTS corporations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  pin_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  corporation_id uuid NOT NULL REFERENCES corporations(id) ON DELETE CASCADE,
  city text NOT NULL,
  beds_needed integer NOT NULL,
  move_in_date date NOT NULL,
  budget_mode text NOT NULL CHECK (budget_mode IN ('per_bed', 'total')),
  budget_amount numeric NOT NULL,
  is_distributed boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('internal', 'external')),
  address_or_area text NOT NULL,
  price numeric NOT NULL,
  budget_mode text NOT NULL CHECK (budget_mode IN ('per_bed', 'total')),
  rooms integer NOT NULL,
  beds integer NOT NULL,
  distance_km numeric NOT NULL,
  terms_notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_selected boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS deals_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  final_price numeric NOT NULL,
  final_move_in_date date NOT NULL,
  notes text,
  file_urls text[] NOT NULL DEFAULT '{}',
  closed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS requests_corporation_idx ON requests (corporation_id);
CREATE INDEX IF NOT EXISTS offers_request_idx ON offers (request_id);
CREATE INDEX IF NOT EXISTS deals_request_idx ON deals_documents (request_id);

ALTER TABLE corporations ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE deals_documents ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON corporations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON requests TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON offers TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON deals_documents TO anon, authenticated;

DROP POLICY IF EXISTS "corporations_read" ON corporations;
CREATE POLICY "corporations_read" ON corporations FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "requests_all" ON requests;
CREATE POLICY "requests_all" ON requests FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "offers_all" ON offers;
CREATE POLICY "offers_all" ON offers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "deals_all" ON deals_documents;
CREATE POLICY "deals_all" ON deals_documents FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

INSERT INTO corporations (id, name, pin_code) VALUES
  ('11111111-1111-1111-1111-111111111111', 'תעשיות אלפא בע״מ', '1234'),
  ('22222222-2222-2222-2222-222222222222', 'מפעלי בתא בע״מ', '2345')
ON CONFLICT (pin_code) DO NOTHING;

INSERT INTO requests (id, corporation_id, city, beds_needed, move_in_date, budget_mode, budget_amount, is_distributed, status, created_at) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'פתח תקווה', 12, '2026-01-15', 'per_bed', 1450, true, 'open', now() - interval '6 days'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'ראשון לציון', 8, '2026-02-01', 'total', 9800, false, 'open', now() - interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'יבנה', 6, '2025-12-20', 'per_bed', 1600, true, 'closed', now() - interval '30 days'),
  ('aaaaaaaa-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 'עכו', 10, '2026-01-05', 'per_bed', 1200, true, 'open', now() - interval '2 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO offers (id, request_id, source, address_or_area, price, budget_mode, rooms, beds, distance_km, terms_notes, updated_at, is_selected) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'internal', 'רח׳ ז׳ברמן 24, פתח תקווה', 1450, 'per_bed', 4, 8, 1.5, 'כולל ארנונה וועד בית. חוזה שנתי.', now() - interval '5 hours', false),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'internal', 'רח׳ הרצל 88, פתח תקווה', 1500, 'per_bed', 3, 6, 2.8, 'דורשים ערבות בנקאית ל-3 חודשים.', now() - interval '96 hours', false),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'external', 'שכונת עין גנים, פתח תקווה', 1350, 'per_bed', 5, 10, 3.2, 'מתווך: משה כהן 052-0000000. תשלום ראשון מראש.', now() - interval '2 hours', false),
  ('bbbbbbbb-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000002', 'internal', 'רח׳ רוטשילד 51, ראשון לציון', 9500, 'total', 4, 6, 4.1, 'כולל חניה. כניסה גמישה.', now() - interval '30 hours', false),
  ('bbbbbbbb-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000004', 'internal', 'רח׳ יהושע 13, עכו', 1180, 'per_bed', 4, 8, 2.2, 'מבנה מאושר אירוח עובדים.', now() - interval '10 hours', false),
  ('bbbbbbbb-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000003', 'internal', 'רח׳ הרב קוק 7, יבנה', 1550, 'per_bed', 3, 6, 1.8, 'חוזה חתום. כניסה מיידית.', now() - interval '25 days', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO deals_documents (request_id, offer_id, final_price, final_move_in_date, notes, file_urls, closed_at) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000006', 1550, '2025-12-20', 'נחתם חוזה לשנה. תשלום ראשון בוצע בהעברה בנקאית.', '{}', now() - interval '24 days')
ON CONFLICT DO NOTHING;
