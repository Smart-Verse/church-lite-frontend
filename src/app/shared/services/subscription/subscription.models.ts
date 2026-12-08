export type SubscriptionResource =
  | 'PERSON'
  | 'ADMIN_USER'
  | 'ACTIVE_CELL'
  | 'CASH_ACCOUNT'
  | 'BANK_ACCOUNT'
  | 'STORAGE_BYTES'
  | 'ACTIVE_PERMISSION_GROUP';

export type SubscriptionFeature =
  | 'EXECUTIVE_DASHBOARD'
  | 'CUSTOM_TRANSLATIONS'
  | 'REPORT_TEMPLATE'
  | 'BASIC_EXPORT'
  | 'FULL_EXPORT'
  | 'PRIORITY_SUPPORT';

export interface SubscriptionResourceUsage {
  resource: SubscriptionResource;
  used: number;
  limitValue: number | null;
  remaining: number | null;
  warningPercentage: number;
  percentage: number;
  allowed: boolean;
}

export interface SubscriptionFeatureAvailability {
  feature: SubscriptionFeature;
  enabled: boolean;
}

export interface CurrentSubscription {
  planCode: 'FREE' | 'ESSENTIAL' | 'PREMIUM' | string;
  planName: string;
  priceMonthly: number;
  status: string;
  currentPeriodEndsAt?: string | null;
  gracePeriodEndsAt?: string | null;
  resources: SubscriptionResourceUsage[];
  features: SubscriptionFeatureAvailability[];
}

export interface CurrentSubscriptionResponse {
  subscription: CurrentSubscription;
}

export type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export type PaidPlanCode = 'ESSENTIAL' | 'PREMIUM';

export interface SubscriptionQuoteRequest {
  planCode: PaidPlanCode;
  billingCycle: BillingCycle;
  promotionCode?: string;
}

export interface SubscriptionQuote {
  baseAmountCents: number;
  monthlyAmountCents: number;
  cycleDiscountCents: number;
  promotionDiscountCents: number;
  promotionDiscountPercentage: number;
  amountCents: number;
}

export interface CreatePaymentLinkResponse {
  url?: string | null;
  orderNsu?: string | null;
  activated: boolean;
  status: string;
  reused: boolean;
}

export interface PaymentHistoryItem {
  id: string;
  planCode: string;
  billingCycle: BillingCycle;
  amountCents: number;
  status: PaymentStatus;
  createdAt: string;
  paidAt?: string | null;
  coverageStartAt?: string | null;
  coverageEndAt?: string | null;
}

export interface PaymentHistoryResponse {
  payments: PaymentHistoryItem[];
}
