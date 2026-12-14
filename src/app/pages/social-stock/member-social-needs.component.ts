import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { SocialStockApi, StockNeed } from './social-stock.api';

@Component({
  selector: 'app-member-social-needs',
  imports: [SharedCommonModule],
  template: `
    <app-loading [showLoading]="loading" />
    <section class="entity-page stock-stack">
      <header class="entity-page__header">
        <div><h1>{{ t.translate('stock_needs_title') }}</h1><p>{{ t.translate('stock_needs_description') }}</p></div>
      </header>
      @if (error) { <p class="stock-error" role="alert">{{ t.translate('stock_request_error') }}</p> }
      @if (!loading && !items.length && !error) { <p>{{ t.translate('stock_no_needs') }}</p> }
      @for (level of levels; track level.id) {
        @if (needs(level.id).length) {
          <section class="stock-panel">
            <h2><span class="stock-tag" [class.stock-danger]="level.id === 'OUT_OF_STOCK'"
              [class.stock-warning]="level.id === 'LOW'">{{ t.translate(level.label) }}</span></h2>
            @for (item of needs(level.id); track item.id) {
              <article class="stock-need">
                <strong>{{ item.name }}</strong>
                <div class="stock-hint">{{ item.categoryName }} · {{ t.translate('stock_unit_' + item.unit) }}</div>
                @if (item.missingQuantity > 0) {
                  <small>{{ t.translate('stock_missing') }} {{ item.missingQuantity | number:'1.0-3' }}</small>
                }
              </article>
            }
          </section>
        }
      }
    </section>
  `,
  styleUrl: './social-stock.page.scss'
})
export class MemberSocialNeedsComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(SocialStockApi);
  private readonly destroy = inject(DestroyRef);
  readonly levels = [{id: 'OUT_OF_STOCK', label: 'stock_needs_urgent'}, {id: 'LOW', label: 'stock_status_low'}] as const;
  items: StockNeed[] = [];
  loading = true;
  error = false;

  ngOnInit(): void {
    this.api.needs().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: data => this.items = data.items,
      error: () => this.error = true
    });
  }

  needs(level: StockNeed['alertLevel']): StockNeed[] {
    return this.items.filter(item => item.alertLevel === level);
  }
}
