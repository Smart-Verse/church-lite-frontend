import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaOption, agendaError } from '../agenda/agenda.api';
import { Schedule, ScheduleApi } from './schedule.api';

@Component({
  selector: 'app-schedule-overview',
  imports: [SharedCommonModule, RouterLink, BreadcrumbModule],
  templateUrl: './schedule-overview.component.html',
  styleUrl: './schedule-overview.component.scss'
})
export class ScheduleOverviewComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly staff = inject(ActivatedRoute).snapshot.data['staff'] === true;
  private readonly api = inject(ScheduleApi);
  private readonly destroy = inject(DestroyRef);
  month = new Date();
  schedules: Schedule[] = [];
  selectedMinistries: AgendaOption[] = [];
  search = '';
  loading = false;
  error = '';
  private version = 0;

  ngOnInit(): void { this.load(); }

  get monthLabel(): string {
    return new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(this.month);
  }

  get ministries(): AgendaOption[] {
    return [...new Map(this.schedules.map(row => [row.ministry.id,row.ministry])).values()];
  }

  get events() {
    const search = this.search.toLocaleLowerCase().trim();
    const ids = new Set(this.selectedMinistries.map(ministry => ministry.id));
    const groups = new Map<string, {event: Schedule['event']; ministries: Schedule[]}>();
    for (const row of this.schedules) {
      if (ids.size && !ids.has(row.ministry.id)) continue;
      if (search && !row.assignments.some(item => item.memberName.toLocaleLowerCase().includes(search))) continue;
      const group = groups.get(row.event.id) ?? {event:row.event,ministries:[]};
      group.ministries.push(row);
      groups.set(row.event.id,group);
    }
    return [...groups.values()];
  }

  move(offset: number): void {
    this.month = new Date(this.month.getFullYear(),this.month.getMonth()+offset,1);
    this.selectedMinistries = [];
    this.load();
  }

  private load(): void {
    const version = ++this.version;
    this.loading = true;
    this.error = '';
    this.api.overview(this.month).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => { if (version === this.version) this.loading = false; })).subscribe({
        next: data => { if (version === this.version) this.schedules = data.schedules; },
        error: error => { if (version === this.version) this.error = agendaError(error); }
      });
  }
}
