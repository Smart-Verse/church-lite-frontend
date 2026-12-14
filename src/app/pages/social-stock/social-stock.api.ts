import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';

export const stockUnits = ['UNIT', 'KG', 'GRAM', 'LITER', 'ML', 'PACK', 'BOX', 'BASKET'] as const;
export type StockUnit = typeof stockUnits[number];
export const stockMovementTypes = ['IN', 'OUT', 'ADJUSTMENT', 'EXPIRED_DISPOSAL'] as const;
export type StockMovementType = typeof stockMovementTypes[number];
export type StockReason = 'DONATION' | 'PURCHASE' | 'CAMPAIGN' | 'BENEFICIARY_DELIVERY' |
  'BASKET_ASSEMBLY' | 'FREE_DELIVERY' | 'EXPIRATION' | 'INVENTORY_ADJUSTMENT';

export interface StockCategory {id: string; name: string; description?: string; active: boolean}
export interface StockItem {
  id: string; name: string; category: StockCategory; unit: StockUnit; currentQuantity: number;
  minimumQuantity: number; active: boolean; tracksExpiration: boolean; publishToSocialWhenLow: boolean; notes?: string;
}
export interface StockBatch {id: string; item: StockItem; expirationDate: string; remainingQuantity: number}
export interface StockBeneficiary {
  id: string; responsibleName: string; phone?: string; neighborhood?: string; address?: string;
  familyMembersCount?: number; notes?: string; active: boolean; linkedPersonId?: string | null;
}
export interface StockMovement {
  id: string; item: StockItem; quantity: number; movementDate: string; notes?: string;
  movementType: StockMovementType; reasonType: StockReason; beneficiary?: StockBeneficiary;
}
export interface StockDashboard {
  items: StockItem[]; batches: StockBatch[]; outOfStock: number; low: number;
  expired: number; expiring: number; expirationWarningDays: number;
}
export interface StockNeed {
  id: string; name: string; categoryName: string; unit: StockUnit;
  alertLevel: 'OUT_OF_STOCK' | 'LOW'; missingQuantity: number;
}
export interface StockSettings {
  id: string; expirationWarningDays: number; showNeedsInMemberPortal: boolean; autoPublishSocialFeed: boolean;
  autoPublishCooldownHours: number; autoPublishTemplate: string; autoPublishAuthorAccessId?: string | null;
}
export interface StockAuthor {id: string; name: string}
export interface MovementDraft {
  itemId: string; quantity: number; movementDate: string; notes: string; reasonType?: StockReason;
  expirationDate?: string | null; batchId?: string | null; beneficiaryId?: string | null;
}
export type StockOperation = 'entry' | 'exit' | 'adjustment';
export type StockExitReason = Extract<StockReason, 'FREE_DELIVERY' | 'BASKET_ASSEMBLY' | 'BENEFICIARY_DELIVERY'>;
export interface StockExitDraft {
  items: {itemId: string; quantity: number; batchId: string | null}[];
  movementDate: string;
  reasonType: StockExitReason;
  beneficiaryId: string | null;
  notes: string;
}

@Injectable({ providedIn: 'root' })
export class SocialStockApi {
  private readonly http = inject(HttpClient);

  dashboard() {
    return this.http.get<StockDashboard>('getSocialStockDashboard');
  }

  register(operation: StockOperation, draft: MovementDraft) {
    const route = {
      entry: 'registerSocialStockEntry',
      exit: 'registerSocialStockExit',
      adjustment: 'registerSocialStockAdjustment'
    }[operation];
    return this.http.post<{ registered: boolean }>(route, draft);
  }

  registerExit(draft: StockExitDraft) {
    return this.http.post<{registered: boolean}>('registerSocialStockExit', draft);
  }

  history(filters: Record<string, string | number | null | undefined>) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, value);
    }
    return this.http.get<{movements: StockMovement[]; total: number}>('getSocialStockMovements', { params });
  }

  authors(search: string) {
    return this.http.get<{authors: StockAuthor[]}>('getSocialStockAuthors', { params: {search} })
      .pipe(map(result => result.authors));
  }

  preview() {
    return this.http.get<{content: string}>('getSocialStockAlertPreview');
  }

  publish(expectedContent: string) {
    return this.http.post<{queued: boolean}>('publishSocialStockAlertNow', { expectedContent });
  }

  needs() {
    return this.http.get<{enabled: boolean; items: StockNeed[]}>('getMemberSocialNeeds');
  }
}

export function dateKey(date: Date | null | undefined): string | null {
  if (!date || !Number.isFinite(date.getTime())) return null;
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function stockError(error: HttpErrorResponse): string {
  const key = error.error?.message;
  return typeof key === 'string' && key.startsWith('social_stock_') ? key : 'stock_request_error';
}

export function localDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}
