import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { MemberAccountSummary, MemberFinancialPortal } from './member-finance.models';
import { MemberFinanceService } from './member-finance.service';

@Component({
  selector: 'app-member-finance',
  imports: [SharedCommonModule, BreadcrumbModule],
  templateUrl: './member-finance.component.html',
  styleUrl: './member-finance.component.scss'
})
export class MemberFinanceComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly service = inject(MemberFinanceService);
  private readonly destroy = inject(DestroyRef);
  data?: MemberFinancialPortal;
  revenueAccounts: MemberAccountSummary[] = [];
  expenseAccounts: MemberAccountSummary[] = [];
  loading = true;
  error = false;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = false;
    this.service.get().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: data => {
        this.data = data;
        this.revenueAccounts = data.accounts.filter(item => item.financialNature === 'REVENUE');
        this.expenseAccounts = data.accounts.filter(item => item.financialNature === 'EXPENSE');
      },
      error: () => this.error = true
    });
  }
}
