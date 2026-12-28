export type BudgetMode = 'per_bed' | 'total';
export type RequestStatus = 'open' | 'closed';
export type OfferSource = 'internal' | 'external' | 'broker';
export type OfferStatus = 'pending_approval' | 'approved' | 'rejected';

export interface Corporation {
  id: string;
  name: string;
}

export interface HousingRequest {
  id: string;
  corporation_id: string;
  city: string;
  beds_needed: number;
  rooms_needed: number;
  move_in_date: string;
  budget_mode: BudgetMode;
  budget_amount: number;
  is_distributed: boolean;
  is_occupied: boolean;
  broker_token: string | null;
  status: RequestStatus;
  created_at: string;
  corporation_name?: string;
}

export interface Offer {
  id: string;
  request_id: string;
  source: OfferSource;
  address_or_area: string;
  price: number;
  budget_mode: BudgetMode;
  rooms: number;
  beds: number;
  distance_km: number | null;
  terms_notes: string | null;
  updated_at: string;
  is_selected: boolean;
  status?: OfferStatus;
  broker_name?: string | null;
  broker_phone?: string | null;
}

export interface DealDocument {
  id: string;
  request_id: string;
  offer_id: string;
  final_price: number;
  final_move_in_date: string;
  notes: string | null;
  file_urls: string[];
  closed_at: string;
}

export interface Workspace {
  requests: HousingRequest[];
  offers: Offer[];
  deals: DealDocument[];
}

export interface AdminWorkspace extends Workspace {
  corporations: { id: string; name: string }[];
}

export const ADMIN_PIN = '9999';
