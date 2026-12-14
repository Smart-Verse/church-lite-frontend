import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize, map, Observable } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { CrudService } from '../../shared/services/crud/crud.service';
import { RequestData } from '../../shared/interfaces/request-data';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { StockHistoryComponent } from './stock-history.component';
import { StockBeneficiary, StockCategory, stockError, StockItem, stockUnits } from './social-stock.api';

interface BeneficiaryMember {
  id: string;
  name: string;
  personMember?: { id: string };
  personalTelphone?: { cellPhone?: string; phone?: string };
  personAddress?: { address?: string; number?: string; complement?: string; neighborhood?: string };
}

export const stockCatalog = {
  socialStockCategories: { endpoint: 'socialStockCategory', title: 'stock_categories', kind: 'category' },
  socialStockItems: { endpoint: 'socialStockItem', title: 'stock_items', kind: 'item' },
  socialBeneficiaries: { endpoint: 'socialBeneficiary', title: 'stock_beneficiaries', kind: 'beneficiary' }
} as const;

@Component({
  selector: 'app-stock-record',
  imports: [SharedCommonModule, BreadcrumbModule, ToggleSwitchModule, RouterLink, StockHistoryComponent],
  templateUrl: './stock-record.component.html',
  styleUrl: './social-stock.page.scss'
})
export class StockRecordComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly crud = inject(CrudService);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  readonly hash = this.route.snapshot.data['stockCatalog'] as keyof typeof stockCatalog;
  readonly config = stockCatalog[this.hash];
  readonly listRoute = ['/home/register', this.hash];
  readonly id = this.route.snapshot.paramMap.get('id');
  readonly category: Partial<StockCategory> = {active: true};
  readonly item: Partial<StockItem> = {unit: 'UNIT', currentQuantity: 0, minimumQuantity: 0, active: true};
  readonly family: Partial<StockBeneficiary> = {active: true};
  linkedMemberName = '';
  memberSelection: BeneficiaryMember | string | null = null;

  readonly searchMembers = (query: string): Observable<BeneficiaryMember[]> => {
    const request = new RequestData();
    request.size = 10;
    request.filter = query.trim() ? 'type eq MEMBER and name eq ' + query.trim() : 'type eq MEMBER';
    request.displayFields = 'id,name,personMember.id,personalTelphone.cellPhone,personalTelphone.phone,'
      + 'personAddress.address,personAddress.number,personAddress.complement,personAddress.neighborhood';
    return this.crud.onGetAll('person', request).pipe(
      map((result: {contents: BeneficiaryMember[]}) => result.contents.filter(member => !!member.personMember?.id))
    );
  };

  loading = false;
  saving = false;
  loadFailed = false;
  error = '';
  get options() {
    return stockUnits.map(id => ({id, label: this.t.translate('stock_unit_' + id)}));
  }

  ngOnInit(): void {
    if (!this.id) return;
    this.loading = true;
    this.crud.onGet(this.config.endpoint, this.id)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
        next: data => {
          Object.assign(this.record, data);
          if (this.config.kind === 'beneficiary' && this.family.linkedPersonId) {
            this.loadLinkedMemberName(this.family.linkedPersonId);
          }
        },
        error: error => { this.error = stockError(error); this.loadFailed = true; }
      });
  }

  get record(): Partial<StockCategory> | Partial<StockItem> | Partial<StockBeneficiary> {
    switch (this.config.kind) {
      case 'category': return this.category;
      case 'item': return this.item;
      case 'beneficiary': return this.family;
    }
  }

  save(): void {
    const name = this.config.kind === 'beneficiary' ? this.family.responsibleName : this.recordName();
    if (!name?.trim() || (this.config.kind === 'item' && (!this.item.category?.id || !this.item.unit
      || this.item.minimumQuantity == null))) {
      this.error = 'stock_required';
      return;
    }
    if (this.saving) return;
    this.saving = true;
    this.error = '';
    const request: Observable<unknown> = this.id
      ? this.crud.onUpdate(this.config.endpoint, this.id, this.record)
      : this.crud.onSave(this.config.endpoint, this.record);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate('common_message_success')});
        void this.router.navigate(this.listRoute);
      },
      error: error => this.error = stockError(error)
    });
  }

  selectMember(selection: BeneficiaryMember | string | null): void {
    this.memberSelection = selection;
    if (!selection || typeof selection === 'string' || !selection.personMember?.id) return;

    const {personAddress, personalTelphone} = selection;
    this.family.linkedPersonId = selection.id;
    this.linkedMemberName = selection.name;
    this.family.responsibleName = selection.name;
    this.family.phone = personalTelphone?.cellPhone?.trim() || personalTelphone?.phone?.trim() || '';
    this.family.neighborhood = personAddress?.neighborhood?.trim() ?? '';
    this.family.address = [personAddress?.address, personAddress?.number, personAddress?.complement]
      .map(part => part?.trim()).filter(Boolean).join(', ');
    this.error = '';
  }

  unlinkMember(): void {
    this.family.linkedPersonId = null;
    this.linkedMemberName = '';
    this.memberSelection = null;
  }

  private loadLinkedMemberName(personId: string): void {
    const request = new RequestData();
    request.size = 1;
    request.filter = 'id eq ' + personId;
    request.displayFields = 'id,name';
    this.crud.onGetAll('person', request).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (result: {contents: BeneficiaryMember[]}) => {
        if (this.family.linkedPersonId === personId) this.linkedMemberName = result.contents[0]?.name ?? '';
      },
      error: () => { /* The saved link remains available even without permission to read members. */ }
    });
  }

  private recordName(): string | undefined {
    return this.config.kind === 'item' ? this.item.name : this.category.name;
  }
}
