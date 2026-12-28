import type { BudgetMode, Offer } from './types';

export function formatILS(amount: number): string {
  return '₪' + Math.round(amount).toLocaleString('he-IL');
}

export function formatDateHeb(dateStr: string): string {
  const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
  return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTimeHeb(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}

export function offerPerBed(offer: Offer, bedsNeeded: number): number {
  return offer.budget_mode === 'total' && bedsNeeded > 0 ? offer.price / bedsNeeded : offer.price;
}

export function budgetPerBed(amount: number, mode: BudgetMode, beds: number): number {
  return mode === 'total' && beds > 0 ? amount / beds : amount;
}

export function offerTotal(offer: Offer, bedsNeeded: number): number {
  return offer.budget_mode === 'per_bed' ? offer.price * bedsNeeded : offer.price;
}

export function budgetLabel(mode: BudgetMode): string {
  return mode === 'per_bed' ? 'מחיר למיטה' : 'מחיר לכל הדירה';
}

export function sourceLabel(source: Offer['source']): string {
  if (source === 'internal') return 'פנימי';
  if (source === 'external') return 'חיצוני';
  return 'מתווך';
}

export function distanceLabel(km: number | null | undefined): string {
  if (km === null || km === undefined || km <= 0) return 'לא הוזן';
  return km + ' ק״מ';
}

export const FRESHNESS_HOURS = 72;

export function isStale(updatedAt: string): boolean {
  return Date.now() - new Date(updatedAt).getTime() > FRESHNESS_HOURS * 3600 * 1000;
}

export function freshnessLabel(updatedAt: string): string {
  const diff = Date.now() - new Date(updatedAt).getTime();
  if (isStale(updatedAt)) return 'עברו 72 שעות — מומלץ לוודא זמינות';
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return 'עודכן לפני פחות משעה';
  return 'עודכן לפני ' + hours + ' שעות';
}
