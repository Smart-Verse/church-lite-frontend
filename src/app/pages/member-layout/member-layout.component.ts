import {Component, DestroyRef, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslateService} from '../../shared/services/translate/translate.service';
import {SocialStockApi} from '../social-stock/social-stock.api';
import {Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {SharedCommonModule} from '../../shared/common/shared-common.module';
import {CookiesService} from '../../shared/services/cookies/cookies.service';
import {EnumCookie} from '../../shared/services/cookies/cookie.enum';
import {TooltipModule} from 'primeng/tooltip';
import {MemberFinancialApprovalService} from '../../services/member-portal/member-financial-approval.service';
import {ScheduleApi} from '../schedules/schedule.api';

@Component({
  selector: 'app-member-layout',
  imports: [SharedCommonModule, RouterLink, RouterLinkActive, RouterOutlet, TooltipModule],
  templateUrl: './member-layout.component.html',
  styleUrls: ['./member-layout.component.scss', './member-layout-collapse.component.scss']
})
export class MemberLayoutComponent {
  collapsed = false;
  moreVisible = false;
  showSocialNeeds = false;
  hasMinistries = false;
  showApprovals = false;
  readonly t = inject(TranslateService);
  readonly canSwitchToStaff: boolean;
  readonly items = [{
    label: 'Feed',
    icon: 'pi pi-images',
    route: '/member',
    exact: true
  }, {
    label: this.t.translate('portal_contributions'),
    icon: 'pi pi-wallet',
    route: '/member/contributions',
    exact: false
  }, {label: 'Grupos', icon: 'pi pi-users', route: '/member/groups', exact: false}, {label: this.t.translate('portal_transparency'), icon: 'pi pi-eye', route: '/member/finance', exact: false}, {
    label: this.t.translate('portal_approvals'),
    icon: 'pi pi-thumbs-up',
    route: '/member/approvals',
    exact: false
  }, {label: this.t.translate('agenda_title'), icon: 'pi pi-calendar', route: '/member/agenda', exact: true},
    {label: this.t.translate('schedule_mine'), icon: 'pi pi-calendar-plus', route: '/member/schedules', exact: false},
    {label: this.t.translate('notification'), icon: 'pi pi-bell', route: '/member/notifications', exact: true}];

  private readonly primaryRoutes = ['/member', '/member/agenda', '/member/schedules', '/member/groups'];
  readonly mobileItems = this.primaryRoutes.map(route => this.items.find(item => item.route === route)!);
  get visibleItems() {
    return this.items.filter(item => item.route !== '/member/approvals' || this.showApprovals);
  }

  get moreItems() {
    return this.visibleItems.filter(item => !this.primaryRoutes.includes(item.route));
  }

  constructor(private readonly cookies: CookiesService, private readonly router: Router) {
    inject(ScheduleApi).myMinistries().pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe({
      next: data => this.hasMinistries = !!data.ministries.length,
      error: () => this.hasMinistries = false
    });
    inject(SocialStockApi).needs().pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe({
      next: data => this.showSocialNeeds = data.enabled,
      error: () => this.showSocialNeeds = false
    });
    inject(MemberFinancialApprovalService).memberApprovalEnabled()
      .pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe({
        next: enabled => this.showApprovals = enabled,
        error: () => this.showApprovals = false
      });
    this.canSwitchToStaff = this.cookies.get(EnumCookie.AVAILABLE_ACCESS_PROFILES).split(',').includes('STAFF');
  }

  switchToStaff(): void {
    this.cookies.set(EnumCookie.ACCESS_PROFILE, 'STAFF');
    this.router.navigate(['/home']);
  }

  logout(): void {
    this.cookies.clear();
    this.router.navigate(['/login']);
  }

  toggleCollapsed(): void {
    this.collapsed = !this.collapsed;
  }
}
