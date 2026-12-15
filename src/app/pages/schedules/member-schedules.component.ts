import { Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize, forkJoin, Observable } from 'rxjs';
import { DialogModule } from 'primeng/dialog';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { agendaError, localDate } from '../agenda/agenda.api';
import { ScheduleApi, Schedule, Candidate, Unavailability, Assignment } from './schedule.api';
import { ScheduleSwapsComponent } from './schedule-swaps.component';
import { ScheduleWeekCard, ScheduleWeekComponent, shiftDays, startOfWeek } from './schedule-week.component';

@Component({
  selector: 'app-member-schedules',
  imports: [SharedCommonModule, RouterLink, BreadcrumbModule, DialogModule, ScheduleSwapsComponent, ScheduleWeekComponent],
  templateUrl: './member-schedules.component.html',
  styleUrl: './member-schedules.component.scss'
})
export class MemberSchedulesComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(ScheduleApi);
  private readonly destroy = inject(DestroyRef);
  readonly embedded = input(false);
  week = startOfWeek(new Date());
  detailId?: string;
  detailsOpen = false;
  loadingSchedules = true;
  tab: 'mine' | 'swaps' | 'unavailable' = 'mine';
  canManage = false;
  schedules: Schedule[] = [];
  unavailable: Unavailability[] = [];
  busy = false;
  error = '';
  dialogError = '';

  action: 'decline' | 'swap' | 'block' = 'block';
  open = false;
  reason = '';
  selected?: Assignment;
  candidates: Candidate[] = [];
  target: string | null = null;
  start: Date | null = null;
  end: Date | null = null;
  blockId: string | null = null;

  ngOnInit(): void {
    if (this.embedded()) {
      this.loadSchedules();
      return;
    }
    this.run(forkJoin({mine: this.api.mine(), ministries: this.api.ministries(), unavailable: this.api.unavailabilities()})
      .pipe(finalize(() => this.loadingSchedules = false)), data => {
      this.schedules = data.mine.schedules;
      this.canManage = !!data.ministries.ministries.length;
      this.unavailable = data.unavailable.unavailabilities;
    });
  }

  get cards(): ScheduleWeekCard[] {
    const startDate = localDate(this.week);
    const endDate = localDate(shiftDays(this.week, 6));
    return this.schedules.filter(schedule => {
      const date = schedule.event.initialDate.slice(0, 10);
      return date >= startDate && date <= endDate;
    }).map(schedule => {
      const current = schedule.assignments.find(assignment => !assignment.replaced);
      const state = current?.status ?? '';
      return {
        id: schedule.id,
        event: schedule.event,
        summary: schedule.ministry.name,
        color: schedule.ministry.color,
        state,
        stateLabel: this.t.translate(state ? 'schedule_response_' + state.toLowerCase() : 'schedule_replaced')
      };
    });
  }

  get detail(): Schedule | undefined {
    return this.schedules.find(schedule => schedule.id === this.detailId);
  }

  openDetails(id: string): void {
    this.detailId = id;
    this.detailsOpen = true;
  }

  returnToDetails(): void {
    if (this.action !== 'block' && this.tab === 'mine' && this.detail) this.detailsOpen = true;
  }

  future(schedule: Schedule): boolean { return new Date(schedule.event.initialDate).getTime() > Date.now(); }

  confirm(assignment: Assignment): void {
    this.run(this.api.respond(assignment.id,'CONFIRMED'), () => this.loadSchedules());
  }

  editResponse(assignment: Assignment, action: 'decline' | 'swap'): void {
    this.detailsOpen = false;
    this.action = action;
    this.selected = assignment;
    this.reason = '';
    this.target = null;
    this.candidates = [];
    this.dialogError = '';
    this.open = true;
    if (action === 'swap') this.run(this.api.swapCandidates(assignment.id), result => this.candidates = result.candidates, true);
  }

  editBlock(item?: Unavailability): void {
    this.action = 'block';
    this.blockId = item?.id ?? null;
    this.start = item ? new Date(item.startDate + 'T12:00:00') : new Date();
    this.end = item ? new Date(item.endDate + 'T12:00:00') : new Date();
    this.reason = item?.reason ?? '';
    this.dialogError = '';
    this.open = true;
  }

  removeBlock(item: Unavailability): void {
    this.run(this.api.deleteUnavailable(item.id), () => this.loadUnavailable());
  }

  submit(): void {
    let request: Observable<unknown>;
    if (this.action === 'block') {
      if (!this.start || !this.end || localDate(this.end) < localDate(this.start)) return;
      request = this.api.saveUnavailable(this.blockId,localDate(this.start),localDate(this.end),this.reason);
    } else if (this.selected) {
      if (this.action === 'decline' && !this.reason.trim()) return;
      request = this.action === 'decline' ? this.api.respond(this.selected.id,'DECLINED',this.reason)
        : this.api.swap(this.selected.id,this.target,this.reason);
    } else return;
    this.run(request, () => {
      this.open = false;
      if (this.action === 'block') this.loadUnavailable();
      else this.loadSchedules();
      if (this.action === 'swap' && !this.embedded()) this.tab = 'swaps';
    }, true);
  }

  private loadSchedules(): void {
    this.loadingSchedules = true;
    this.api.mine().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loadingSchedules = false)).subscribe({
      next: result => this.schedules = result.schedules,
      error: error => this.error = agendaError(error)
    });
  }
  private loadUnavailable(): void { this.run(this.api.unavailabilities(), result => this.unavailable = result.unavailabilities); }

  private run<T>(request: Observable<T>, after: (value: T) => void, dialog = false): void {
    this.busy = true;
    this.error = this.dialogError = '';
    request.pipe(takeUntilDestroyed(this.destroy),finalize(() => this.busy = false)).subscribe({
      next: after,
      error: error => dialog ? this.dialogError = agendaError(error) : this.error = agendaError(error)
    });
  }
}
