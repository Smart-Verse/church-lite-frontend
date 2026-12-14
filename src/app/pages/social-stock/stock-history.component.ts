import { Component, DestroyRef, inject, Input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize, Subscription } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { DataTable, DataTableRequest } from '../../shared/components/datatable/datatable';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { localDate, SocialStockApi, stockError, stockMovementTypes } from './social-stock.api';

@Component({
  selector: 'app-stock-history',
  imports: [SharedCommonModule, BreadcrumbModule],
  host: { '[class.fill-content-height]': '!beneficiaryId' },
  templateUrl: './stock-history.component.html',
  styleUrl: './stock-history.component.scss'
})
export class StockHistoryComponent implements OnInit {
  @Input() beneficiaryId?: string;

  readonly t = inject(TranslateService);
  private readonly api = inject(SocialStockApi);
  private readonly destroy = inject(DestroyRef);
  readonly table = new DataTable();
  loading = false;
  appending = false;
  error = '';
  private request?: Subscription;

  ngOnInit(): void {
    this.table.fields = [
      { field: 'itemName', header: 'stock_item', width: '20%' },
      { field: 'date', header: 'stock_movement_date', width: '' },
      { field: 'quantity', header: 'stock_quantity', width: '' },
      { field: 'type', header: 'stock_type', width: '' },
      { field: 'reason', header: 'stock_reason', width: '' },
      { field: 'beneficiaryName', header: 'stock_beneficiary', width: '' },
      { field: 'notes', header: 'stock_notes', width: '20%' },
    ];
    if (this.beneficiaryId) {
      this.table.fields = this.table.fields.filter(field => field.field !== 'beneficiaryName');
    } else {
      this.table.filters = [
        { field: 'itemId', type: 'entity-select', label: 'stock_item', route: 'socialStockItem', optionLabel: 'name' },
        { field: 'beneficiaryId', type: 'entity-select', label: 'stock_beneficiary', route: 'socialBeneficiary', optionLabel: 'responsibleName' },
        { field: 'movementType', type: 'select', label: 'stock_type', options: stockMovementTypes.map(value => ({
          value, label: 'stock_type_' + value
        })) },
        { field: 'startDate', type: 'date', label: 'stock_date_start' },
        { field: 'endDate', type: 'date', label: 'stock_date_end' },
      ];
    }
    this.load();
  }

  load(request?: DataTableRequest): void {
    if (request?.append && this.error) return;
    this.request?.unsubscribe();
    const page = Math.max(0, (request?.offset ?? 0) - 1);
    const size = request?.size ?? this.table.size;
    const filters = request?.filterParams;
    const locale = this.t.currentLanguage();
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short' });
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
    this.appending = request?.append === true;
    this.loading = true;
    this.error = '';
    this.request = this.api.history({
      itemId: filters?.['itemId'], beneficiaryId: this.beneficiaryId ?? filters?.['beneficiaryId'],
      movementType: filters?.['movementType'], startDate: filters?.['startDate'], endDate: filters?.['endDate'],
      search: request?.searchTerm, size, offset: page
    }).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: response => {
        const rows = response.movements.map(movement => ({
          id: movement.id,
          itemName: movement.item.name,
          date: date.format(localDate(movement.movementDate)),
          quantity: `${number.format(movement.quantity)} ${this.t.translate('stock_unit_' + movement.item.unit)}`,
          type: this.t.translate('stock_type_' + movement.movementType),
          reason: this.t.translate('stock_reason_' + movement.reasonType),
          beneficiaryName: movement.beneficiary?.responsibleName ?? '—',
          notes: movement.notes || '—',
        }));
        if (request?.append) {
          const loadedIds = new Set(this.table.values.map(row => row.id));
          this.table.values = [...this.table.values, ...rows.filter(row => !loadedIds.has(row.id))];
        } else {
          this.table.values = rows;
        }
        this.table.totalRecords = response.total;
        this.table.page = page + 1;
        this.table.size = size;
      },
      error: error => {
        this.error = stockError(error);
        if (!request?.append) {
          this.table.values = [];
          this.table.totalRecords = 0;
          this.table.page = 1;
        }
      }
    });
  }
}
