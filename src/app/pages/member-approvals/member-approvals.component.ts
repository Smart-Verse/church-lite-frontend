import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import {
  FinancialStatement,
  MemberFinancialApprovalService
} from '../../services/member-portal/member-financial-approval.service';

@Component({
  selector: 'app-member-approvals',
  imports: [SharedCommonModule, BreadcrumbModule],
  templateUrl: './member-approvals.component.html',
  styleUrl: './member-approvals.component.scss'
})
export class MemberApprovalsComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly service = inject(MemberFinancialApprovalService);
  private readonly destroy = inject(DestroyRef);
  items: FinancialStatement[] = [];
  enabled = false;
  loading = true;
  voting: {id: string; approved: boolean} | null = null;
  loadError = false;
  voteError = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = false;
    this.service.memberList().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: data => {
        this.enabled = data.enabled;
        this.items = data.statements;
      },
      error: () => this.loadError = true
    });
  }

  vote(item: FinancialStatement, approved: boolean): void {
    if (!this.enabled || this.voting || item.status !== 'OPEN' || item.alreadyVoted) return;
    this.voteError = '';
    this.voting = {id: item.id, approved};
    this.service.vote(item.id, approved).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.voting = null)).subscribe({
      next: updated => this.items = this.items.map(current => current.id === updated.id ? updated : current),
      error: error => {
        if (error.error?.message === 'member_financial_approval_already_voted') {
          this.items = this.items.map(current => current.id === item.id ? {...current, alreadyVoted: true} : current);
        } else {
          this.voteError = 'portal_vote_error';
        }
      }
    });
  }
}
