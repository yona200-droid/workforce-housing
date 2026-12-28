/*
# Broker WhatsApp workflow, occupancy action, rooms_needed + server-side PIN isolation

1. Plain-English explanation
Adds the broker distribution pipeline (unique unguessable links, pending broker
submissions, admin approval), the "הדירה מאוכלסת" occupancy action, a rooms field
on requests, and locks the database so browser clients can NEVER read or write
tables directly — every read/write now goes through server-side functions that
verify the corporation PIN (or admin PIN, or a valid broker token) before doing
anything. This is what guarantees a broker cannot approve offers, read other
requests, or touch the deals vault.

2. Modified tables
- `requests`: + `rooms_needed` (int, default 3), + `is_occupied` (bool), +
  `broker_token` (text, unique when present; NULL = link revoked).
- `offers`: + `status` ('pending_approval' | 'approved' | 'rejected'),
  + `broker_name`, + `broker_phone` (visible to admin only);
  `distance_km` is now nullable so unknown distance is NULL, never a fake 0.
- Existing seeded rows backfilled: plausible rooms counts, tokens generated for
  already-distributed requests, all existing offers marked 'approved'.

3. Security changes
- ALL direct table privileges revoked from anon/authenticated. RLS stays enabled;
  no policies = zero direct access, even if someone guesses the API.
- New SECURITY DEFINER functions (search_path fixed), each verifying the
  corporation PIN / admin PIN / broker token server-side:
  corp_login, admin_login, corp_workspace, corp_create_request,
  corp_distribute_request, corp_add_external_offer, corp_close_deal,
  corp_mark_occupied, corp_update_deal_files, admin_workspace,
  admin_approve_offer, admin_reject_offer, broker_get_request, broker_submit_offer.
- corp_workspace strips broker_name/broker_phone — corporations never see broker
  contact details; pending/rejected offers are excluded from corporation views.
- EXECUTE granted to anon (the role every browser session uses). No Supabase
  user accounts exist in this app; the functions ARE the auth layer.
*/

-- ============================================================
-- Schema additions
-- ============================================================
ALTER TABLE requests ADD COLUMN IF NOT EXISTS rooms_needed integer NOT NULL DEFAULT 3;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS is_occupied boolean NOT NULL DEFAULT false;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS broker_token text;

ALTER TABLE offers ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS broker_name text;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS broker_phone text;
ALTER TABLE offers ALTER COLUMN distance_km DROP NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'offers_status_check') THEN
    ALTER TABLE offers ADD CONSTRAINT offers_status_check
      CHECK (status IN ('pending_approval', 'approved', 'rejected'));
  END IF;
END $$;

-- Backfill: plausible room counts (rooms ≈ half the beds, min 1)
UPDATE requests SET rooms_needed = GREATEST(1, (beds_needed + 1) / 2);

-- Backfill: tokens for already-distributed seeded requests
UPDATE requests
SET broker_token = encode(sha256((id::text || clock_timestamp()::text)::bytea), 'hex')
WHERE is_distributed = true AND broker_token IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS requests_broker_token_idx
  ON requests (broker_token) WHERE broker_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS offers_status_idx ON offers (status);

-- ============================================================
-- Lockdown: clients may never touch tables directly
-- ============================================================
REVOKE ALL ON corporations FROM anon, authenticated;
REVOKE ALL ON requests FROM anon, authenticated;
REVOKE ALL ON offers FROM anon, authenticated;
REVOKE ALL ON deals_documents FROM anon, authenticated;

-- ============================================================
-- Auth / login functions
-- ============================================================
CREATE OR REPLACE FUNCTION corp_login(p_pin text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;
  RETURN json_build_object('id', v_corp.id, 'name', v_corp.name);
END $$;

CREATE OR REPLACE FUNCTION admin_login(p_pin text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF trim(p_pin) <> '9999' THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;
  RETURN json_build_object('ok', true);
END $$;

-- ============================================================
-- Corporation workspace & mutations (PIN verified server-side)
-- ============================================================
CREATE OR REPLACE FUNCTION corp_workspace(p_pin text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  RETURN json_build_object(
    'requests', (
      SELECT COALESCE(json_agg(to_jsonb(r) ORDER BY r.created_at DESC), '[]'::json)
      FROM requests r WHERE r.corporation_id = v_corp.id
    ),
    'offers', (
      SELECT COALESCE(json_agg(json_build_object(
          'id', o.id,
          'request_id', o.request_id,
          'source', o.source,
          'address_or_area', o.address_or_area,
          'price', o.price,
          'budget_mode', o.budget_mode,
          'rooms', o.rooms,
          'beds', o.beds,
          'distance_km', o.distance_km,
          'terms_notes', o.terms_notes,
          'updated_at', o.updated_at,
          'is_selected', o.is_selected
        ) ORDER BY o.updated_at DESC), '[]'::json)
      FROM offers o
      JOIN requests r ON r.id = o.request_id
      WHERE r.corporation_id = v_corp.id
        AND o.status = 'approved'
    ),
    'deals', (
      SELECT COALESCE(json_agg(to_jsonb(d) ORDER BY d.closed_at DESC), '[]'::json)
      FROM deals_documents d
      JOIN requests r ON r.id = d.request_id
      WHERE r.corporation_id = v_corp.id
    )
  );
END $$;

CREATE OR REPLACE FUNCTION corp_create_request(
  p_pin text, p_city text, p_beds integer, p_rooms integer,
  p_move_in date, p_budget_mode text, p_budget_amount numeric
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
  v_req requests;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  INSERT INTO requests (corporation_id, city, beds_needed, rooms_needed, move_in_date, budget_mode, budget_amount, is_distributed, status)
  VALUES (v_corp.id, trim(p_city), p_beds, GREATEST(1, p_rooms), p_move_in, p_budget_mode, p_budget_amount, false, 'open')
  RETURNING * INTO v_req;

  RETURN to_jsonb(v_req);
END $$;

CREATE OR REPLACE FUNCTION corp_distribute_request(p_pin text, p_request_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
  v_req requests;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  SELECT * INTO v_req FROM requests
  WHERE id = p_request_id AND corporation_id = v_corp.id;
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  IF v_req.broker_token IS NULL THEN
    UPDATE requests
    SET broker_token = encode(sha256((id::text || random()::text || clock_timestamp()::text)::bytea), 'hex'),
        is_distributed = true
    WHERE id = v_req.id
    RETURNING * INTO v_req;
  ELSE
    UPDATE requests SET is_distributed = true WHERE id = v_req.id;
  END IF;

  RETURN json_build_object('broker_token', v_req.broker_token, 'is_distributed', true);
END $$;

CREATE OR REPLACE FUNCTION corp_add_external_offer(
  p_pin text, p_request_id uuid, p_address text, p_price numeric,
  p_budget_mode text, p_rooms integer, p_beds integer,
  p_distance_km numeric, p_notes text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
  v_offer offers;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM requests WHERE id = p_request_id AND corporation_id = v_corp.id) THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  INSERT INTO offers (request_id, source, address_or_area, price, budget_mode, rooms, beds, distance_km, terms_notes, status)
  VALUES (p_request_id, 'external', trim(p_address), p_price, p_budget_mode, p_rooms, p_beds,
          NULLIF(p_distance_km, 0), NULLIF(trim(p_notes), ''), 'approved')
  RETURNING * INTO v_offer;

  RETURN to_jsonb(v_offer);
END $$;

CREATE OR REPLACE FUNCTION corp_close_deal(
  p_pin text, p_offer_id uuid, p_final_price numeric, p_final_move_in date, p_notes text
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
  v_deal deals_documents;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM offers o JOIN requests r ON r.id = o.request_id
    WHERE o.id = p_offer_id AND r.corporation_id = v_corp.id
  ) THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  INSERT INTO deals_documents (request_id, offer_id, final_price, final_move_in_date, notes, file_urls)
  SELECT o.request_id, o.id, p_final_price, p_final_move_in, NULLIF(trim(p_notes), ''), '{}'
  FROM offers o WHERE o.id = p_offer_id
  RETURNING * INTO v_deal;

  UPDATE offers SET is_selected = true WHERE id = p_offer_id;
  UPDATE requests SET status = 'closed' WHERE id = v_deal.request_id;

  RETURN to_jsonb(v_deal);
END $$;

CREATE OR REPLACE FUNCTION corp_mark_occupied(p_pin text, p_request_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  UPDATE requests
  SET status = 'closed', is_occupied = true, broker_token = NULL
  WHERE id = p_request_id AND corporation_id = v_corp.id;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  RETURN json_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION corp_update_deal_files(p_pin text, p_deal_id uuid, p_files text[])
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_corp corporations;
BEGIN
  SELECT * INTO v_corp FROM corporations WHERE pin_code = trim(p_pin);
  IF NOT FOUND THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  UPDATE deals_documents d SET file_urls = p_files
  FROM requests r
  WHERE d.request_id = r.id AND d.id = p_deal_id AND r.corporation_id = v_corp.id;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  RETURN json_build_object('ok', true);
END $$;

-- ============================================================
-- Admin workspace & approval queue (admin PIN verified)
-- ============================================================
CREATE OR REPLACE FUNCTION admin_workspace(p_pin text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF trim(p_pin) <> '9999' THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  RETURN json_build_object(
    'corporations', (
      SELECT COALESCE(json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.name), '[]'::json)
      FROM corporations c
    ),
    'requests', (
      SELECT COALESCE(json_agg(to_jsonb(r) || jsonb_build_object('corporation_name', c.name) ORDER BY r.created_at DESC), '[]'::json)
      FROM requests r JOIN corporations c ON c.id = r.corporation_id
    ),
    'offers', (
      SELECT COALESCE(json_agg(to_jsonb(o) ORDER BY o.updated_at DESC), '[]'::json)
      FROM offers o
    ),
    'deals', (
      SELECT COALESCE(json_agg(to_jsonb(d) ORDER BY d.closed_at DESC), '[]'::json)
      FROM deals_documents d
    )
  );
END $$;

CREATE OR REPLACE FUNCTION admin_approve_offer(p_pin text, p_offer_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF trim(p_pin) <> '9999' THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  UPDATE offers SET status = 'approved', updated_at = now()
  WHERE id = p_offer_id AND status = 'pending_approval';

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  RETURN json_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION admin_reject_offer(p_pin text, p_offer_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF trim(p_pin) <> '9999' THEN
    RETURN json_build_object('error', 'invalid_pin');
  END IF;

  UPDATE offers SET status = 'rejected'
  WHERE id = p_offer_id AND status = 'pending_approval';

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'not_found');
  END IF;

  RETURN json_build_object('ok', true);
END $$;

-- ============================================================
-- Broker flow (no login — token-protected)
-- ============================================================
CREATE OR REPLACE FUNCTION broker_get_request(p_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_req requests;
BEGIN
  SELECT * INTO v_req FROM requests
  WHERE broker_token = trim(p_token)
    AND is_distributed = true
    AND status = 'open'
    AND is_occupied = false;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'unavailable');
  END IF;

  RETURN json_build_object(
    'city', v_req.city,
    'beds_needed', v_req.beds_needed,
    'rooms_needed', v_req.rooms_needed,
    'move_in_date', v_req.move_in_date,
    'budget_mode', v_req.budget_mode,
    'budget_amount', v_req.budget_amount
  );
END $$;

CREATE OR REPLACE FUNCTION broker_submit_offer(
  p_token text, p_address text, p_price numeric, p_budget_mode text,
  p_rooms integer, p_beds integer, p_notes text,
  p_broker_name text, p_broker_phone text, p_honeypot text DEFAULT ''
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_req requests;
  v_offer offers;
BEGIN
  -- Honeypot filled: pretend success without storing anything (anti-spam)
  IF COALESCE(trim(p_honeypot), '') <> '' THEN
    RETURN json_build_object('ok', true);
  END IF;

  SELECT * INTO v_req FROM requests
  WHERE broker_token = trim(p_token)
    AND is_distributed = true
    AND status = 'open'
    AND is_occupied = false;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'unavailable');
  END IF;

  INSERT INTO offers (request_id, source, address_or_area, price, budget_mode, rooms, beds, distance_km, terms_notes, status, broker_name, broker_phone)
  VALUES (v_req.id, 'broker', trim(p_address), p_price, p_budget_mode, p_rooms, p_beds,
          NULL, NULLIF(trim(p_notes), ''), 'pending_approval',
          NULLIF(trim(p_broker_name), ''), NULLIF(trim(p_broker_phone), ''))
  RETURNING * INTO v_offer;

  RETURN json_build_object('ok', true);
END $$;

-- ============================================================
-- Grants: browser sessions (anon) may ONLY call these functions
-- ============================================================
GRANT EXECUTE ON FUNCTION corp_login(text) TO anon;
GRANT EXECUTE ON FUNCTION admin_login(text) TO anon;
GRANT EXECUTE ON FUNCTION corp_workspace(text) TO anon;
GRANT EXECUTE ON FUNCTION corp_create_request(text, text, integer, integer, date, text, numeric) TO anon;
GRANT EXECUTE ON FUNCTION corp_distribute_request(text, uuid) TO anon;
GRANT EXECUTE ON FUNCTION corp_add_external_offer(text, uuid, text, numeric, text, integer, integer, numeric, text) TO anon;
GRANT EXECUTE ON FUNCTION corp_close_deal(text, uuid, numeric, date, text) TO anon;
GRANT EXECUTE ON FUNCTION corp_mark_occupied(text, uuid) TO anon;
GRANT EXECUTE ON FUNCTION corp_update_deal_files(text, uuid, text[]) TO anon;
GRANT EXECUTE ON FUNCTION admin_workspace(text) TO anon;
GRANT EXECUTE ON FUNCTION admin_approve_offer(text, uuid) TO anon;
GRANT EXECUTE ON FUNCTION admin_reject_offer(text, uuid) TO anon;
GRANT EXECUTE ON FUNCTION broker_get_request(text) TO anon;
GRANT EXECUTE ON FUNCTION broker_submit_offer(text, text, numeric, text, integer, integer, text, text, text, text) TO anon;
