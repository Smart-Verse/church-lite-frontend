import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { MemberDashboard } from './member-dashboard.models';
import { MemberDashboardService } from './member-dashboard.service';

@Component({
  selector: 'app-member-home',
  imports: [SharedCommonModule, RouterLink, BreadcrumbModule],
  templateUrl: './member-home.component.html',
  styleUrl: './member-home.component.scss'
})
export class MemberHomeComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly dashboardService = inject(MemberDashboardService);
  private readonly destroy = inject(DestroyRef);
  dashboard?: MemberDashboard;
  loading = true;
  error = false;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = false;
    this.dashboardService.get().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: dashboard => this.dashboard = dashboard,
      error: () => this.error = true
    });
  }
}
