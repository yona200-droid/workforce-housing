import { supabase } from './supabase';
import type { AdminWorkspace, BudgetMode, DealDocument, HousingRequest, Offer, Workspace } from './types';

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function corpLogin(pin: string): Promise<{ id: string; name: string } | null> {
  const res = await rpc<{ id?: string; name?: string; error?: string }>('corp_login', { p_pin: pin });
  return res.error ? null : { id: res.id!, name: res.name! };
}

export async function adminLogin(pin: string): Promise<boolean> {
  const res = await rpc<{ ok?: boolean; error?: string }>('admin_login', { p_pin: pin });
  return !res.error && !!res.ok;
}

export async function loadCorpWorkspace(pin: string): Promise<Workspace | null> {
  const res = await rpc<{ error?: string } & Partial<Workspace>>('corp_workspace', { p_pin: pin });
  if (res.error) return null;
  return {
    requests: (res.requests ?? []) as HousingRequest[],
    offers: (res.offers ?? []) as Offer[],
    deals: (res.deals ?? []) as DealDocument[],
  };
}

export async function loadAdminWorkspace(pin: string): Promise<AdminWorkspace | null> {
  const res = await rpc<{ error?: string } & Partial<AdminWorkspace>>('admin_workspace', { p_pin: pin });
  if (res.error) return null;
  return {
    corporations: (res.corporations ?? []) as { id: string; name: string }[],
    requests: (res.requests ?? []) as HousingRequest[],
    offers: (res.offers ?? []) as Offer[],
    deals: (res.deals ?? []) as DealDocument[],
  };
}

export async function createRequest(
  pin: string,
  input: { city: string; beds_needed: number; rooms_needed: number; move_in_date: string; budget_mode: BudgetMode; budget_amount: number }
): Promise<HousingRequest> {
  return rpc<HousingRequest>('corp_create_request', {
    p_pin: pin,
    p_city: input.city,
    p_beds: input.beds_needed,
    p_rooms: input.rooms_needed,
    p_move_in: input.move_in_date,
    p_budget_mode: input.budget_mode,
    p_budget_amount: input.budget_amount,
  });
}

export async function distributeRequest(pin: string, requestId: string): Promise<string> {
  const res = await rpc<{ broker_token: string }>('corp_distribute_request', { p_pin: pin, p_request_id: requestId });
  return res.broker_token;
}

export async function addExternalOffer(
  pin: string,
  input: {
    request_id: string; address_or_area: string; price: number; budget_mode: BudgetMode;
    rooms: number; beds: number; distance_km: number | null; terms_notes: string;
  }
): Promise<void> {
  await rpc('corp_add_external_offer', {
    p_pin: pin,
    p_request_id: input.request_id,
    p_address: input.address_or_area,
    p_price: input.price,
    p_budget_mode: input.budget_mode,
    p_rooms: input.rooms,
    p_beds: input.beds,
    p_distance_km: input.distance_km,
    p_notes: input.terms_notes,
  });
}

export async function closeDeal(
  pin: string, offerId: string, finalPrice: number, finalMoveIn: string, notes: string
): Promise<DealDocument> {
  return rpc<DealDocument>('corp_close_deal', {
    p_pin: pin, p_offer_id: offerId, p_final_price: finalPrice,
    p_final_move_in: finalMoveIn, p_notes: notes,
  });
}

export async function markOccupied(pin: string, requestId: string): Promise<void> {
  await rpc('corp_mark_occupied', { p_pin: pin, p_request_id: requestId });
}

export async function updateDealFiles(pin: string, dealId: string, files: string[]): Promise<void> {
  await rpc('corp_update_deal_files', { p_pin: pin, p_deal_id: dealId, p_files: files });
}

export async function approveOffer(pin: string, offerId: string): Promise<void> {
  await rpc('admin_approve_offer', { p_pin: pin, p_offer_id: offerId });
}

export async function rejectOffer(pin: string, offerId: string): Promise<void> {
  await rpc('admin_reject_offer', { p_pin: pin, p_offer_id: offerId });
}

export interface BrokerRequestInfo {
  city: string;
  beds_needed: number;
  rooms_needed: number;
  move_in_date: string;
  budget_mode: BudgetMode;
  budget_amount: number;
}

export async function getBrokerRequest(token: string): Promise<BrokerRequestInfo | null> {
  const res = await rpc<{ error?: string } & Partial<BrokerRequestInfo>>('broker_get_request', { p_token: token });
  if (res.error) return null;
  return {
    city: res.city!,
    beds_needed: res.beds_needed!,
    rooms_needed: res.rooms_needed!,
    move_in_date: res.move_in_date!,
    budget_mode: res.budget_mode!,
    budget_amount: res.budget_amount!,
  };
}

export async function submitBrokerOffer(
  token: string,
  input: {
    address: string; price: number; budget_mode: BudgetMode; rooms: number; beds: number;
    notes: string; broker_name: string; broker_phone: string; honeypot?: string;
  }
): Promise<boolean> {
  const res = await rpc<{ ok?: boolean; error?: string }>('broker_submit_offer', {
    p_token: token,
    p_address: input.address,
    p_price: input.price,
    p_budget_mode: input.budget_mode,
    p_rooms: input.rooms,
    p_beds: input.beds,
    p_notes: input.notes,
    p_broker_name: input.broker_name,
    p_broker_phone: input.broker_phone,
    p_honeypot: input.honeypot ?? '',
  });
  return !res.error && !!res.ok;
}
