import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { DialogModule } from 'primeng/dialog';
import { finalize, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import {
  dateKey, localDate, SocialStockApi, StockBatch, StockDashboard,
  stockError, StockItem, StockOperation, StockReason
} from './social-stock.api';

@Component({
  selector: 'app-stock-dashboard',
  imports: [SharedCommonModule, BreadcrumbModule, DialogModule, RouterLink],
  templateUrl: './stock-dashboard.component.html',
  styleUrl: './social-stock.page.scss'
})
export class StockDashboardComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(SocialStockApi);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  readonly localDate = localDate;

  dashboard?: StockDashboard;
  loading = true;
  loadError = '';
  tab: string | number = 'critical';
  status = 'all';
  category = 'all';
  search = '';

  drawer = false;
  operation: StockOperation = 'entry';
  item: StockItem | null = null;
  itemLocked = false;
  quantity: number | null = null;
  movementDate: Date | null = new Date();
  expirationDate: Date | null = null;
  batchId = 'auto';
  reason: StockReason = 'DONATION';
  notes = '';
  saving = false;
  movementError = '';

  previewVisible = false;
  previewContent = '';
  previewLoading = false;
  previewError = '';

  readonly itemOptions = (query: string) => of((this.dashboard?.items ?? [])
    .filter(item => item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0, 25));

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.api.dashboard().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: result => this.dashboard = result,
      error: error => this.loadError = stockError(error)
    });
  }

  selectKpi(tab: string, status = 'all'): void {
    this.tab = tab;
    this.status = status;
  }

  get categories(): {name: string; id: string}[] {
    const categories = new Map((this.dashboard?.items ?? []).map(item => [item.category.id, item.category]));
    return [{id: 'all', name: this.t.translate('stock_all_categories')}, ...categories.values()];
  }

  get statuses(): {name: string; id: string}[] {
    return ['all', 'out', 'low', 'ok'].map(id => ({id, name: this.t.translate('stock_status_' + id)}));
  }

  get displayed(): StockItem[] {
    const query = (this.search || '').toLocaleLowerCase().trim();
    return (this.dashboard?.items ?? []).filter(item => {
      const status = this.itemStatus(item);
      return (this.tab !== 'critical' || status !== 'ok') && (this.status === 'all' || this.status === status)
        && (this.category === 'all' || this.category === item.category.id)
        && (item.name.toLocaleLowerCase().includes(query) || item.category.name.toLocaleLowerCase().includes(query));
    });
  }

  get reasons(): {name: string; id: StockReason}[] {
    const ids: StockReason[] = ['DONATION', 'CAMPAIGN', 'PURCHASE'];
    return ids.map(id => ({id, name: this.t.translate('stock_reason_' + id)}));
  }

  get batchOptions(): {name: string; id: string}[] {
    const today = dateKey(new Date())!;
    const lots = (this.dashboard?.batches ?? []).filter(batch => batch.item.id === this.item?.id
      && (this.reason === 'EXPIRATION' ? batch.expirationDate < today
        : this.operation === 'adjustment' || batch.expirationDate >= today));
    const options = lots.map((batch, index) => ({
      id: batch.id,
      name: `${localDate(batch.expirationDate).toLocaleDateString()} · ${batch.remainingQuantity}${index === 0
        && this.reason !== 'EXPIRATION' ? ' · ' + this.t.translate('stock_fefo_first') : ''}`
    }));
    return options.length ? [{id: 'auto', name: this.t.translate('stock_fefo')}, ...options] : [];
  }

  get available(): number {
    if (!this.item) return 0;
    if (this.batchId !== 'auto') {
      return this.dashboard?.batches.find(batch => batch.id === this.batchId)?.remainingQuantity ?? 0;
    }
    if (this.operation === 'adjustment') return this.item.currentQuantity;
    const today = dateKey(new Date())!;
    const expired = (this.dashboard?.batches ?? [])
      .filter(batch => batch.item.id === this.item?.id && batch.expirationDate < today)
      .reduce((sum, batch) => sum + batch.remainingQuantity, 0);
    return Math.round((this.item.currentQuantity - expired) * 1000) / 1000;
  }

  get withdrawing(): boolean {
    return this.operation === 'exit' || (this.operation === 'adjustment' && (this.quantity ?? 0) < 0);
  }

  itemStatus(item: StockItem): string {
    return item.currentQuantity === 0 ? 'out' : item.currentQuantity <= item.minimumQuantity ? 'low' : 'ok';
  }

  missing(item: StockItem): number {
    return Math.max(0, item.minimumQuantity - item.currentQuantity);
  }

  daysLeft(batch: StockBatch): number {
    const [year, month, day] = batch.expirationDate.split('-').map(Number);
    const today = new Date();
    return Math.round((Date.UTC(year, month - 1, day) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  }

  begin(operation: StockOperation, item: StockItem | null = null, expired?: StockBatch): void {
    this.operation = operation;
    this.item = item;
    this.itemLocked = item !== null;
    this.quantity = expired?.remainingQuantity ?? null;
    this.movementDate = new Date();
    this.expirationDate = null;
    this.notes = this.movementError = '';
    this.reason = expired ? 'EXPIRATION' : operation === 'entry' ? 'DONATION' : 'FREE_DELIVERY';
    this.batchId = expired?.id ?? 'auto';
    this.drawer = true;
  }

  submit(): void {
    const date = dateKey(this.movementDate);
    if (this.saving) return;
    if (!this.item?.id || !this.quantity || !date) {
      this.movementError = !this.item?.id ? 'social_stock_item_invalid'
        : !this.quantity ? 'social_stock_quantity_invalid' : 'social_stock_date_invalid';
      return;
    }
    if (this.withdrawing && Math.abs(this.quantity) > this.available) {
      this.movementError = 'social_stock_insufficient_balance';
      return;
    }
    if (!this.withdrawing && this.item.tracksExpiration && !this.expirationDate) {
      this.movementError = 'social_stock_expiration_required';
      return;
    }
    this.saving = true;
    this.movementError = '';
    this.api.register(this.operation, {
      itemId: this.item.id, quantity: this.quantity, movementDate: date,
      notes: this.notes, expirationDate: dateKey(this.expirationDate),
      reasonType: this.reason, batchId: this.batchId === 'auto' ? null : this.batchId
    }).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.drawer = false;
        this.success('stock_movement_saved');
        this.load();
      },
      error: error => this.movementError = stockError(error)
    });
  }

  get shareableNeeds(): StockItem[] {
    return (this.dashboard?.items ?? []).filter(item => item.publishToSocialWhenLow && this.itemStatus(item) !== 'ok');
  }

  async copyList(): Promise<void> {
    const items = this.shareableNeeds;
    if (!items.length) return;
    const text = [this.t.translate('stock_needs_title'), ...items.map(item => `• ${item.name}`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      this.success('stock_copied');
    } catch {
      this.toast.error({summary: this.t.translate('common_message'), detail: this.t.translate('stock_request_error')});
    }
  }

  openPreview(): void {
    this.previewVisible = this.previewLoading = true;
    this.previewContent = this.previewError = '';
    this.api.preview().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.previewLoading = false)).subscribe({
      next: response => this.previewContent = response.content,
      error: error => this.previewError = stockError(error)
    });
  }

  publish(): void {
    if (!this.previewContent || this.previewLoading) return;
    this.previewLoading = true;
    this.api.publish(this.previewContent)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.previewLoading = false)).subscribe({
        next: () => { this.previewVisible = false; this.success('stock_publication_queued'); },
        error: error => this.previewError = stockError(error)
      });
  }

  private success(key: string): void {
    this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate(key)});
  }
}
