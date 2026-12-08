import { HttpClient } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import {
  CreatePaymentLinkResponse,
  CurrentSubscription,
  CurrentSubscriptionResponse,
  PaymentHistoryResponse,
  SubscriptionFeature,
  SubscriptionResource,
  SubscriptionQuote,
  SubscriptionQuoteRequest,
  SubscriptionResourceUsage
} from './subscription.models';

@Injectable({providedIn: 'root'})
export class SubscriptionService {
  private readonly currentState = signal<CurrentSubscription | null>(null);
  private readonly loadingState = signal(false);
  private readonly resolvedState = signal(false);
  private requestInProgress = false;

  readonly current = this.currentState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly resolved = this.resolvedState.asReadonly();
  readonly isFree = computed(() => this.currentState()?.planCode === 'FREE');

  constructor(private readonly http: HttpClient, private readonly router: Router) {}

  load(force = false): void {
    if (this.requestInProgress || (!force && this.currentState())) return;
    this.requestInProgress = true;
    this.loadingState.set(true);
    this.http.get<CurrentSubscriptionResponse>('getCurrentSubscription')
      .pipe(finalize(() => {
        this.requestInProgress = false;
        this.loadingState.set(false);
        this.resolvedState.set(true);
      }))
      .subscribe({
        next: response => this.currentState.set(response.subscription),
        error: () => this.currentState.set(null)
      });
  }

  reset(): void {
    this.currentState.set(null);
    this.resolvedState.set(false);
  }

  resource(resource: SubscriptionResource): SubscriptionResourceUsage | undefined {
    return this.currentState()?.resources.find(item => item.resource === resource);
  }

  canCreate(resource: SubscriptionResource): boolean {
    return this.resource(resource)?.allowed ?? true;
  }

  hasFeature(feature: SubscriptionFeature): boolean {
    if (!this.resolvedState()) return false;
    return this.currentState()?.features.find(item => item.feature === feature)?.enabled ?? false;
  }

  requestUpgrade(returnUrl = this.router.url): void {
    void this.router.navigate(['/checkout'], { state: { returnUrl } });
  }

  quotePayment(request: SubscriptionQuoteRequest): Observable<SubscriptionQuote> {
    return this.http.post<SubscriptionQuote>('quoteSubscriptionPayment', request);
  }

  createPaymentLink(
    request: SubscriptionQuoteRequest,
    expectedAmountCents: number
  ): Observable<CreatePaymentLinkResponse> {
    return this.http.post<CreatePaymentLinkResponse>('createPaymentLink', { ...request, expectedAmountCents });
  }

  paymentHistory(): Observable<PaymentHistoryResponse> {
    return this.http.get<PaymentHistoryResponse>('getPaymentHistory');
  }
}
