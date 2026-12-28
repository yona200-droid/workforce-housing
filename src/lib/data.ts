import { supabase } from './supabase';
import type { Corporation, DealDocument, HousingRequest, Offer } from './types';

export interface Workspace {
  requests: HousingRequest[];
  offers: Offer[];
  deals: DealDocument[];
}

export async function loadWorkspace(): Promise<Workspace> {
  const [reqRes, offRes, dealRes] = await Promise.all([
    supabase.from('requests').select('*').order('created_at', { ascending: false }),
    supabase.from('offers').select('*').order('updated_at', { ascending: false }),
    supabase.from('deals_documents').select('*').order('closed_at', { ascending: false }),
  ]);
  if (reqRes.error) throw reqRes.error;
  if (offRes.error) throw offRes.error;
  if (dealRes.error) throw dealRes.error;
  return {
    requests: (reqRes.data ?? []) as HousingRequest[],
    offers: (offRes.data ?? []) as Offer[],
    deals: (dealRes.data ?? []) as DealDocument[],
  };
}

export async function loadCorporations(): Promise<Corporation[]> {
  const { data, error } = await supabase.from('corporations').select('*').order('name');
  if (error) throw error;
  return (data ?? []) as Corporation[];
}
