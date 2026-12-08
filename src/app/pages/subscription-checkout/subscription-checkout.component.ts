import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import {
  BillingCycle,
  PaidPlanCode,
  PaymentHistoryItem,
  SubscriptionQuote
} from '../../shared/services/subscription/subscription.models';
import { SubscriptionService } from '../../shared/services/subscription/subscription.service';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { InputTextComponent } from '../../shared/components/inputs/input-text/input-text.component';

@Component({
  selector: 'app-subscription-checkout',
  imports: [CommonModule, FormsModule, ButtonModule, InputTextComponent, RouterLink],
  templateUrl: './subscription-checkout.component.html',
  styleUrl: './subscription-checkout.component.scss'
})
export class SubscriptionCheckoutComponent implements OnInit {
  readonly cycles: ReadonlyArray<{ labelKey: string; value: BillingCycle }> = [
    { labelKey: 'subscription_cycle_monthly', value: 'MONTHLY' },
    { labelKey: 'subscription_cycle_quarterly', value: 'QUARTERLY' },
    { labelKey: 'subscription_cycle_semiannual', value: 'SEMIANNUAL' }
  ];
  readonly plans: ReadonlyArray<{ code: PaidPlanCode; labelKey: string; features: string[] }> = [
    { code: 'ESSENTIAL', labelKey: 'subscription_essential', features: [
      'subscription_essential_people', 'subscription_essential_users', 'subscription_paid_features'
    ] },
    { code: 'PREMIUM', labelKey: 'subscription_premium', features: [
      'subscription_premium_people', 'subscription_premium_users', 'subscription_premium_support'
    ] }
  ];

  planCode: PaidPlanCode = 'ESSENTIAL';
  billingCycle: BillingCycle = 'MONTHLY';
  promotionCode = '';
  appliedCode = '';
  quote: SubscriptionQuote | null = null;
  quoteError = '';
  quoteLoading = false;
  checkoutLoading = false;
  activated = false;
  history: PaymentHistoryItem[] = [];
  historyLoading = false;

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly returnUrl = this.checkoutReturnUrl();
  private readonly currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  private quoteRequest?: Subscription;

  constructor(
    public readonly subscription: SubscriptionService,
    public readonly translate: TranslateService,
    private readonly toast: ToastService
  ) {}

  ngOnInit(): void {
    this.refreshQuote();
    this.loadHistory();
  }

  private checkoutReturnUrl() {
    const previous = this.router.currentNavigation()?.extras.state?.['returnUrl']
      ?? (typeof history === 'undefined' ? undefined : history.state?.returnUrl);
    return typeof previous === 'string' && /^\/home(?:[/?#]|$)/.test(previous)
      ? this.router.parseUrl(previous)
      : this.router.createUrlTree(['/home', 'dashboard']);
  }

  selectOffer(): void {
    this.appliedCode = '';
    this.refreshQuote();
  }

  applyPromotion(): void {
    const code = this.promotionCode.trim();
    if (code) this.refreshQuote(code);
  }

  removePromotion(): void {
    this.promotionCode = '';
    this.appliedCode = '';
    this.refreshQuote();
  }

  refreshQuote(code = ''): void {
    this.quoteRequest?.unsubscribe();
    this.quote = null;
    this.quoteError = '';
    this.quoteLoading = true;
    this.quoteRequest = this.subscription.quotePayment({
      planCode: this.planCode,
      billingCycle: this.billingCycle,
      promotionCode: code || undefined
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.quoteLoading = false)
    ).subscribe({
      next: quote => {
        this.quote = quote;
        this.appliedCode = code;
      },
      error: (error: HttpErrorResponse) => {
        this.appliedCode = '';
        this.quoteError = this.paymentError(error);
      }
    });
  }

  checkout(): void {
    if (this.checkoutLoading || !this.quote) return;
    this.checkoutLoading = true;
    this.subscription.createPaymentLink({
      planCode: this.planCode,
      billingCycle: this.billingCycle,
      promotionCode: this.appliedCode || undefined
    }, this.quote.amountCents).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.checkoutLoading = false)
    ).subscribe({
      next: response => {
        if (response.activated) {
          this.activated = true;
          this.subscription.load(true);
          this.loadHistory();
          return;
        }
        const checkoutUrl = this.validCheckoutUrl(response.url);
        if (checkoutUrl) {
          window.location.assign(checkoutUrl);
          return;
        }
        this.toast.error({
          summary: this.translate.translate('common_message'),
          detail: this.translate.translate('subscription_checkout_invalid_url')
        });
      },
      error: (error: HttpErrorResponse) => {
        const key = this.paymentError(error);
        if (key.startsWith('promotion_code_') || key === 'payment_quote_changed') {
          this.quote = null;
          this.appliedCode = '';
          this.quoteError = key;
        } else if (error.status !== 403 && error.status !== 422) {
          this.toast.error({
            summary: this.translate.translate('common_message'),
            detail: this.translate.translate(key)
          });
        }
      }
    });
  }

  money(cents: number): string {
    return this.currency.format(cents / 100);
  }

  cycleLabel(cycle: BillingCycle): string {
    const option = this.cycles.find(item => item.value === cycle);
    return option ? this.translate.translate(option.labelKey) : cycle;
  }

  planLabel(planCode: string): string {
    const plan = this.plans.find(item => item.code === planCode);
    return plan ? this.translate.translate(plan.labelKey) : planCode;
  }

  statusLabel(status: string): string {
    return this.translate.translate(`subscription_payment_status_${status.toLowerCase()}`);
  }

  private loadHistory(): void {
    this.historyLoading = true;
    this.subscription.paymentHistory()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.historyLoading = false))
      .subscribe({
        next: response => this.history = response.payments ?? [],
        error: () => this.history = []
      });
  }

  private paymentError(error: HttpErrorResponse): string {
    const code = typeof error.error === 'string'
      ? error.error
      : error.error?.message ?? error.error?.detail ?? error.error?.error;
    return typeof code === 'string' && (code.startsWith('promotion_code_') || code === 'payment_quote_changed')
      ? code : 'subscription_checkout_error';
  }

  private validCheckoutUrl(value?: string | null): string | null {
    if (!value) return null;
    try {
      const url = new URL(value);
      const localHttp = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
      return url.protocol === 'https:' || localHttp ? url.toString() : null;
    } catch {
      return null;
    }
  }
}
