import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { TableModule } from 'primeng/table';
import { finalize, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import {
  dateKey, localDate, SocialStockApi, StockBeneficiary, StockDashboard, stockError,
  StockExitDraft, StockExitReason, StockItem
} from './social-stock.api';

interface ExitLine {
  item: StockItem;
  quantity: number;
  batchId: string;
}

interface BatchOption {
  id: string;
  name: string;
  quantity: number;
}

@Component({
  selector: 'app-stock-exit',
  imports: [SharedCommonModule, BreadcrumbModule, RouterLink, TableModule],
  templateUrl: './stock-exit.component.html',
  styleUrl: './stock-exit.component.scss'
})
export class StockExitComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly dashboardRoute = '/home/social-stock';
  private readonly api = inject(SocialStockApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly today = dateKey(new Date())!;
  private readonly batchOptionsByItem = new Map<string, BatchOption[]>();
  private catalog: StockItem[] = [];

  lines: ExitLine[] = [];
  item: StockItem | string | null = null;
  quantity: number | null = null;
  batchId = 'auto';
  editingLine?: ExitLine;
  lineError = '';
  movementDate: Date | null = new Date();
  reason: StockExitReason = 'FREE_DELIVERY';
  beneficiary: StockBeneficiary | string | null = null;
  notes = '';
  loading = true;
  saving = false;
  loadError = '';
  submitError = '';

  readonly itemOptions = (query: string) => of(this.catalog.filter(item =>
    item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).slice(0, 25));

  get reasons(): { id: StockExitReason; name: string }[] {
    return [
      { id: 'FREE_DELIVERY', name: this.t.translate('stock_destination_simple') },
      { id: 'BASKET_ASSEMBLY', name: this.t.translate('stock_reason_BASKET_ASSEMBLY') },
      { id: 'BENEFICIARY_DELIVERY', name: this.t.translate('stock_reason_BENEFICIARY_DELIVERY') }
    ];
  }

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.api.dashboard().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: dashboard => {
        this.catalog = dashboard.items;
        this.setBatchOptions(dashboard);
        const selectedId = this.route.snapshot.queryParamMap.get('itemId');
        this.item = this.catalog.find(item => item.id === selectedId) ?? null;
      },
      error: error => this.loadError = stockError(error)
    });
  }

  get hasItemDraft(): boolean {
    return !!(this.editingLine || this.item || this.quantity !== null);
  }

  get batchOptions(): BatchOption[] {
    const itemId = typeof this.item === 'object' ? this.item?.id : undefined;
    return this.batchOptionsByItem.get(itemId ?? '') ?? [];
  }

  get available(): number {
    return this.batchOptions.find(option => option.id === this.batchId)?.quantity ?? 0;
  }

  setItem(item: StockItem | string | null): void {
    this.item = item;
    this.batchId = 'auto';
    this.lineError = '';
  }

  saveLine(): void {
    const item = typeof this.item === 'object' ? this.item : null;
    const quantity = this.quantity;
    if (!item?.id) {
      this.lineError = 'social_stock_item_invalid';
      return;
    }
    if (this.lines.some(line => line !== this.editingLine && line.item.id === item.id)) {
      this.lineError = 'social_stock_exit_duplicate_item';
      return;
    }
    if (quantity === null || !Number.isFinite(quantity) || quantity <= 0 || Math.round(quantity * 1000) / 1000 !== quantity) {
      this.lineError = 'social_stock_quantity_invalid';
      return;
    }
    if (quantity > this.available) {
      this.lineError = 'social_stock_insufficient_balance';
      return;
    }
    const line = {item, quantity, batchId: this.batchId};
    this.lines = this.editingLine
      ? this.lines.map(current => current === this.editingLine ? line : current)
      : [...this.lines, line];
    this.clearLine();
  }

  editLine(line: ExitLine): void {
    this.editingLine = line;
    this.item = line.item;
    this.quantity = line.quantity;
    this.batchId = line.batchId;
    this.lineError = '';
  }

  removeLine(line: ExitLine): void {
    this.lines = this.lines.filter(current => current !== line);
  }

  clearLine(): void {
    this.editingLine = undefined;
    this.item = null;
    this.quantity = null;
    this.batchId = 'auto';
    this.lineError = '';
    this.submitError = '';
  }

  batchLabel(line: ExitLine): string {
    if (line.batchId === 'auto') return this.t.translate('stock_batch_automatic');
    return this.batchOptionsByItem.get(line.item.id)?.find(option => option.id === line.batchId)?.name ?? '—';
  }

  submit(): void {
    if (this.loading || this.loadError || this.saving) return;
    const date = dateKey(this.movementDate);
    if (!date || date > this.today) {
      this.submitError = 'social_stock_date_invalid';
      return;
    }
    const beneficiary = typeof this.beneficiary === 'object' ? this.beneficiary : null;
    const beneficiaryId = beneficiary?.active ? beneficiary.id : null;
    if ((this.reason === 'BENEFICIARY_DELIVERY' || this.beneficiary) && !beneficiaryId) {
      this.submitError = 'social_stock_beneficiary_invalid';
      return;
    }
    if (this.hasItemDraft || !this.lines.length) {
      this.submitError = this.hasItemDraft ? 'stock_exit_pending_item' : 'social_stock_exit_items_invalid';
      return;
    }
    const items: StockExitDraft['items'] = this.lines.map(line => ({
      itemId: line.item.id, quantity: line.quantity, batchId: line.batchId === 'auto' ? null : line.batchId
    }));

    this.saving = true;
    this.submitError = '';
    this.api.registerExit({
      items, movementDate: date, reasonType: this.reason, notes: this.notes, beneficiaryId
    }).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate('stock_movement_saved')});
        void this.router.navigateByUrl(this.dashboardRoute);
      },
      error: error => this.submitError = stockError(error)
    });
  }

  private setBatchOptions({items, batches}: StockDashboard): void {
    this.batchOptionsByItem.clear();
    for (const item of items) {
      this.batchOptionsByItem.set(item.id, [{id: 'auto', name: this.t.translate('stock_fefo'), quantity: item.currentQuantity}]);
    }
    const locale = this.t.currentLanguage();
    const number = new Intl.NumberFormat(locale, {maximumFractionDigits: 3});
    for (const batch of batches) {
      const options = this.batchOptionsByItem.get(batch.item.id);
      if (!options) continue;
      if (batch.expirationDate < this.today) {
        options[0].quantity -= batch.remainingQuantity;
        continue;
      }
      const date = localDate(batch.expirationDate).toLocaleDateString(locale);
      const priority = options.length === 1 ? ` · ${this.t.translate('stock_fefo_first')}` : '';
      options.push({id: batch.id, quantity: batch.remainingQuantity,
        name: `${date} · ${number.format(batch.remainingQuantity)}${priority}`});
    }
    for (const options of this.batchOptionsByItem.values()) {
      options[0].quantity = Math.max(0, Math.round(options[0].quantity * 1000) / 1000);
    }
  }
}
