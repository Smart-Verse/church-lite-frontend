import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  PLATFORM_ID,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import {DatePipe, isPlatformBrowser, NgTemplateOutlet} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {TableModule} from 'primeng/table';
import {DataTable, DataTableRequest, Filters} from './datatable';
import {DrawerModule} from 'primeng/drawer';
import {RequestData} from "../../interfaces/request-data";
import {IconFieldModule} from "primeng/iconfield";
import {InputIconModule} from "primeng/inputicon";
import {InputTextModule} from "primeng/inputtext";
import {PaginatorModule, PaginatorState} from 'primeng/paginator';
import {ConfirmDialogModule} from 'primeng/confirmdialog';
import {ConfirmationService} from 'primeng/api';
import {FormsModule} from "@angular/forms";
import {SelectModule} from "primeng/select";
import {TranslateService} from '../../services/translate/translate.service';
import {TooltipModule} from 'primeng/tooltip';
import {Router} from '@angular/router';
import {ScreenReportButtonComponent} from '../screen-report-button/screen-report-button.component';
import {InputDateComponent} from '../inputs/input-date/input-date.component';
import {AutoCompleteComponent} from '../inputs/auto-complete/auto-complete.component';
import {DropdownComponent} from '../inputs/dropdown/dropdown.component';


export enum Action {
  DELETE,
  EDIT,
  ADD
}

@Component({
  selector: 'app-datatable',
  imports: [
    ButtonModule,
    CheckboxModule,
    TableModule,
    DrawerModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    PaginatorModule,
    ConfirmDialogModule,
    FormsModule,
    SelectModule,
    TooltipModule,
    ScreenReportButtonComponent,
    InputDateComponent,
    AutoCompleteComponent,
    DropdownComponent,
    NgTemplateOutlet
  ],
  providers: [
    ConfirmationService,
    DatePipe
  ],
  templateUrl: './datatable.component.html',
  styleUrl: './datatable.component.scss'
})
export class DatatableComponent implements OnChanges, AfterViewInit, OnDestroy {


  sidebarVisible: boolean = false;
  quickSearch: string = "";
  selectedRows: unknown[] = [];
  filterValues: Record<string, any> = {};
  appliedFilter: string = "";
  orderField: string = "";
  orderDirection: 'asc' | 'desc' | '' = '';
  readonly tableStyle = {width: "100%", "min-width": "42rem"};
  @Input() config: DataTable = new DataTable();
  @Input() loading: boolean = false;
  @Input() readOnly = false;
  @Input() selectable?: boolean;
  @Input() showQuickSearch = true;
  @Input() searchByTerm = false;
  @Input() sortable = true;
  @Input() createDisabled: boolean = false;
  @Input() createDisabledReason: string = '';
  @ViewChild('mobileSentinel') mobileSentinel?: ElementRef<HTMLElement>;

  @Output() onRegister: EventEmitter<any> = new EventEmitter();
  @Output() onRefresh = new EventEmitter<DataTableRequest>();
  private appliedFilterParams: Record<string, string> = {};
  private appliedSearchTerm = '';
  private mobileObserver?: IntersectionObserver;
  private requestingNextPage = false;

  constructor(
    private confirmationService: ConfirmationService,
    public readonly translateService: TranslateService,
    private datePipe: DatePipe,
    private readonly router: Router,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["config"] && !changes["config"].firstChange) {
      this.quickSearch = "";
      this.selectedRows = [];
      this.filterValues = {};
      this.appliedFilter = "";
      this.appliedFilterParams = {};
      this.appliedSearchTerm = '';
      this.orderField = "";
      this.orderDirection = "";
      this.sidebarVisible = false;
      this.initializeFilterDefaults();
      this.restoreFilterState();
    }
    if (changes["config"]?.firstChange) {
      this.initializeFilterDefaults();
      this.restoreFilterState();
    }
    if (changes["loading"] && !this.loading) {
      this.requestingNextPage = false;
      if (isPlatformBrowser(this.platformId)) {
        setTimeout(() => {
          const sentinel = this.mobileSentinel?.nativeElement;
          if (!sentinel) return;
          this.mobileObserver?.unobserve(sentinel);
          this.mobileObserver?.observe(sentinel);
        });
      }
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || !this.mobileSentinel) return;
    this.mobileObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) this.loadNextMobilePage();
    }, {rootMargin: '240px 0px'});
    this.mobileObserver.observe(this.mobileSentinel.nativeElement);
  }

  ngOnDestroy(): void {
    this.mobileObserver?.disconnect();
    this.mobileObserver = undefined;
  }

  onRowData(row: any, header: string, col: any) {
    const keys = header.split(".");
    let value = keys.reduce((obj, key) => (obj && obj[key] !== undefined ? obj[key] : null), row);
    return this.onCustomValue(value, col);
  }

  onCustomValue(value: any, col: any): any {
    if (col.customValue) {
      switch (col.customValue) {
        case "MONEY":
          value = parseFloat(value).toFixed(2);
          break;
        case "DATE":
          value = this.datePipe.transform(value, 'dd/MM/yyyy')!;
          break;
        case "ACTIVE_STATUS":
          value = this.translateService.translate(value ? 'status_active' : 'status_inactive');
          break;
        default:
          break;
      }
    }
    return value
  }

  pageChange($event: PaginatorState) {
    this.emitRefresh({size: $event.rows, offset: $event.page ? $event.page + 1 : 0});
  }

  private loadNextMobilePage(): void {
    if (!isPlatformBrowser(this.platformId)
      || !window.matchMedia('(max-width: 768px)').matches
      || this.loading || this.requestingNextPage
      || this.config.values.length >= this.config.totalRecords) return;
    this.requestingNextPage = true;
    this.emitRefresh({size: this.config.size, offset: this.config.page + 1, append: true});
  }

  private emitRefresh(pagination: Partial<Pick<RequestData, 'size' | 'offset' | 'append'>> = {}): void {
    if (!pagination.append) this.selectedRows = [];
    this.onRefresh.emit({
      ...new RequestData(),
      ...pagination,
      filter: this.appliedFilter,
      filterParams: this.appliedFilterParams,
      searchTerm: this.appliedSearchTerm || undefined,
      order: this.currentOrder(),
    });
  }

  onShowFilters() {
    this.sidebarVisible = !this.sidebarVisible;
  }

  onRegisterData(item: any, action: Action) {
    if (action === Action.ADD && this.createDisabled) return;
    let obj = {
      data: item,
      action: action
    }
    this.onRegister.emit(obj);
  }

  get selectionEnabled(): boolean {
    return this.selectable ?? !this.readOnly;
  }

  onRefreshData(clearSearch = true): void {
    if (clearSearch) {
      this.quickSearch = '';
      this.appliedSearchTerm = '';
    }
    this.filterValues = {};
    this.initializeFilterDefaults();
    this.appliedFilter = "";
    this.appliedFilterParams = {};
    this.orderField = "";
    this.orderDirection = "";
    this.sidebarVisible = false;
    if (this.appliedSearchTerm) {
      this.persistFilterState();
    } else {
      this.clearStoredFilterState();
    }
    this.emitRefresh();
  }

  onApplyFilters(): void {
    this.appliedFilter = this.buildFilter();
    this.persistFilterState();
    this.sidebarVisible = false;
    this.emitRefresh();
  }

  updateQuickSearch(value: string): void {
    this.quickSearch = value;
    if (!value && this.appliedSearchTerm) this.onQuickSearch();
  }

  onQuickSearch(): void {
    if (this.searchByTerm) {
      this.appliedSearchTerm = this.quickSearch.trim();
    } else {
      const value = this.sanitizeFilterValue(this.quickSearch);
      this.filterValues = {};
      const field = this.config.filters[0]?.field;
      this.appliedFilter = value && field ? field + " eq " + value : "";
      this.appliedFilterParams = value && field ? {[field]: value} : {};
    }
    this.persistFilterState();
    this.emitRefresh();
  }

  onSort(field: string): void {
    if (this.orderField !== field) {
      this.orderField = field;
      this.orderDirection = 'asc';
    } else if (this.orderDirection === 'asc') {
      this.orderDirection = 'desc';
    } else {
      this.orderField = '';
      this.orderDirection = '';
    }
    this.persistFilterState();
    this.emitRefresh();
  }

  sortIcon(field: string): string {
    if (this.orderField !== field || !this.orderDirection) return 'pi pi-sort-alt';
    return this.orderDirection === 'asc' ? 'pi pi-sort-amount-up-alt' : 'pi pi-sort-amount-down';
  }

  isSorted(field: string): boolean {
    return this.orderField === field && !!this.orderDirection;
  }

  private buildFilter(): string {
    this.appliedFilterParams = {};
    return this.config.filters
      .map(filter => {
        if (filter.type === 'field-select') return '';
        const value = this.filterValue(filter);
        if (!value) return "";
        const field = filter.fieldSourceKey
          ? this.filterValues[filter.fieldSourceKey] || filter.field
          : filter.field;
        this.appliedFilterParams[filter.key ?? field] = value;
        return filter.operator === "nullability"
          ? field + " " + value
          : field + " " + (filter.operator ?? "eq") + " " + value;
      })
      .filter(Boolean)
      .join(" and ");
  }

  private sanitizeFilterValue(value: string): string {
    return value.trim().replace(/\s+(and|or)\s+/gi, " ");
  }

  private filterValue(filter: Filters): string {
    const value = this.filterValues[filter.key ?? filter.field];
    if (value === null || value === undefined || value === '') return '';
    if (filter.type === 'entity-select') return value.id ?? value.hash ?? '';
    if (filter.type === 'date') return this.localDate(value);
    return this.sanitizeFilterValue(String(value));
  }

  private localDate(value: Date | string): string {
    if (typeof value === 'string') return value;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private initializeFilterDefaults(): void {
    this.config.filters.forEach(filter => {
      if (filter.defaultValue !== undefined) {
        this.filterValues[filter.key ?? filter.field] = filter.defaultValue;
      }
    });
  }

  private restoreFilterState(): void {
    if (!isPlatformBrowser(this.platformId) || !this.config.storageKey) return;
    const rawState = sessionStorage.getItem(this.filterStorageKey());
    if (!rawState) return;

    try {
      const state = JSON.parse(rawState) as {
        filterValues?: Record<string, any>;
        appliedFilter?: string;
        appliedFilterParams?: Record<string, string>;
        appliedSearchTerm?: string;
        quickSearch?: string;
        orderField?: string;
        orderDirection?: 'asc' | 'desc' | '';
      };
      this.filterValues = state.filterValues ?? this.filterValues;
      this.config.filters.filter(filter => filter.type === 'date').forEach(filter => {
        const key = filter.key ?? filter.field;
        const value = this.filterValues[key];
        if (typeof value === 'string' && value) this.filterValues[key] = new Date(`${value}T00:00:00`);
      });
      this.appliedFilter = state.appliedFilter ?? '';
      this.appliedFilterParams = state.appliedFilterParams ?? {};
      this.appliedSearchTerm = state.appliedSearchTerm ?? '';
      this.quickSearch = state.quickSearch ?? '';
      this.orderField = state.orderField ?? '';
      this.orderDirection = state.orderDirection ?? '';
      if (this.appliedFilter || this.appliedSearchTerm || this.currentOrder()) {
        queueMicrotask(() => this.emitRefresh());
      }
    } catch {
      sessionStorage.removeItem(this.filterStorageKey());
    }
  }

  private persistFilterState(): void {
    if (!isPlatformBrowser(this.platformId) || !this.config.storageKey) return;
    const serializedValues = {...this.filterValues};
    this.config.filters.filter(filter => filter.type === 'date').forEach(filter => {
      const key = filter.key ?? filter.field;
      const value = serializedValues[key];
      if (value) serializedValues[key] = this.localDate(value);
    });
    sessionStorage.setItem(this.filterStorageKey(), JSON.stringify({
      filterValues: serializedValues,
      appliedFilter: this.appliedFilter,
      appliedFilterParams: this.appliedFilterParams,
      appliedSearchTerm: this.appliedSearchTerm,
      quickSearch: this.quickSearch,
      orderField: this.orderField,
      orderDirection: this.orderDirection
    }));
  }

  private clearStoredFilterState(): void {
    if (isPlatformBrowser(this.platformId) && this.config.storageKey) {
      sessionStorage.removeItem(this.filterStorageKey());
    }
  }

  private filterStorageKey(): string {
    return `church-lite:datatable-filters:${this.config.storageKey}`;
  }

  private currentOrder(): string {
    return this.orderField && this.orderDirection ? `${this.orderField} ${this.orderDirection}` : '';
  }

  translatedOptions(options?: { label: string; value: string }[]): { label: string; value: string }[] {
    return (options ?? []).map(option => ({...option, label: this.translateService.translate(option.label)}));
  }

  get reportScreen(): string {
    return this.router.url.split('?')[0];
  }

  get reportData(): Record<string, unknown> {
    return {
      contents: this.config.values,
      total: this.config.totalRecords,
      size: this.config.size,
      offset: Math.max(0, this.config.page - 1),
      filter: this.appliedFilter,
      order: this.currentOrder(),
    };
  }

  onDeleteData(item: any, action: Action) {
    this.confirmationService.confirm({
      message: this.translateService.translate("common_message_confirmation_delete"),
      header: this.translateService.translate("common_message_header_confirmation_delete"),
      icon: 'pi pi-info-circle',
      acceptButtonStyleClass: "p-button-danger p-button-text",
      rejectButtonStyleClass: "p-button-text p-button-text",
      acceptLabel: this.translateService.translate("common_action_yes"),
      rejectLabel: this.translateService.translate("common_action_no"),
      acceptIcon: "none",
      rejectIcon: "none",
      accept: () => {
        this.onRegisterData(item, action)
      },
      reject: () => {
      }
    });
  }
}
