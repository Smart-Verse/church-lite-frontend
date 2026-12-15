import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize, forkJoin, Observable } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaEvent, AgendaOption, agendaError, localDate } from '../agenda/agenda.api';
import { Candidate, Conflict, Schedule, ScheduleApi, Skill } from './schedule.api';
import { ScheduleAvatarComponent } from './schedule-avatar.component';
import { ScheduleSwapsComponent } from './schedule-swaps.component';
import { MemberSchedulesComponent } from './member-schedules.component';
import { ScheduleWeekCard, ScheduleWeekComponent, shiftDays, startOfWeek } from './schedule-week.component';

@Component({
  selector: 'app-schedule-manage',
  imports: [SharedCommonModule, RouterLink, BreadcrumbModule, ScheduleAvatarComponent, ScheduleSwapsComponent, ScheduleWeekComponent, MemberSchedulesComponent],
  templateUrl: './schedule-manage.component.html',
  styleUrl: './schedule-manage.component.scss'
})
export class ScheduleManageComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly staff = inject(ActivatedRoute).snapshot.data['staff'] === true;
  private readonly api = inject(ScheduleApi);
  private readonly destroy = inject(DestroyRef);
  ministries: AgendaOption[] = [];
  ministryId: string | null = null;
  week = startOfWeek(new Date());
  events: AgendaEvent[] = [];
  schedules: Schedule[] = [];
  skills: Skill[] = [];
  selected?: AgendaEvent;
  schedule?: Schedule;
  arrival = '';
  notes = '';
  loading = false;
  busy = false;
  error = '';

  panel: 'details' | 'volunteers' | null = null;
  pickerError = '';
  conflict?: Conflict;
  candidates: Candidate[] = [];
  finding = false;
  skillId: string | null = null;
  replaces: string | null = null;
  query = '';
  section: 'board' | 'mine' | 'swaps' = 'board';
  private requestVersion = 0;
  private candidateVersion = 0;

  ngOnInit(): void {
    this.run(this.api.ministries(), ({ministries}) => {
      this.ministries = ministries;
      this.ministryId = ministries[0]?.id ?? null;
      this.load();
    });
  }

  get cards(): ScheduleWeekCard[] {
    const schedulesByEvent = new Map(this.schedules.map(schedule => [schedule.event.id, schedule]));
    return this.events.map(event => {
      const schedule = schedulesByEvent.get(event.id);
      return {
        id: event.id,
        event,
        state: schedule?.status ?? '',
        stateLabel: this.t.translate(schedule ? 'schedule_state_' + schedule.status.toLowerCase() : 'schedule_none'),
        summary: schedule ? this.progress(schedule) : undefined,
        color: event.eventTypeColor
      };
    });
  }

  get available(): Candidate[] { return this.filtered.filter(candidate => candidate.availability === 'AVAILABLE'); }
  get blocked(): Candidate[] { return this.filtered.filter(candidate => candidate.availability !== 'AVAILABLE'); }

  get past(): boolean {
    return !!this.selected && new Date(this.selected.initialDate).getTime() <= Date.now();
  }

  load(): void {
    if (!this.ministryId) return;
    const version = ++this.requestVersion;
    this.loading = true;
    this.error = '';
    forkJoin({
      board: this.api.board(this.ministryId, localDate(this.week), localDate(shiftDays(this.week, 6))),
      team: this.api.team(this.ministryId)
    })
      .pipe(takeUntilDestroyed(this.destroy),finalize(() => {
        if (version === this.requestVersion) this.loading = false;
      })).subscribe({
        next: ({board,team}) => {
          if (version !== this.requestVersion) return;
          this.events = board.events;
          this.schedules = board.schedules;
          this.skills = team.skills.filter(skill => skill.active);
          const selected = this.events.find(event => event.id === this.selected?.id);
          if (selected) {
            this.selected = selected;
            this.schedule = this.schedules.find(schedule => schedule.event.id === selected.id);
          }
        },
        error: error => { if (version === this.requestVersion) this.error = agendaError(error); }
      });
  }

  selectMinistry(id: string | null): void {
    if (id === this.ministryId) return;
    this.ministryId = id;
    this.clearBoard();
    this.load();
  }

  selectWeek(date: Date): void {
    if (date.getTime() === this.week.getTime()) return;
    this.week = date;
    this.clearBoard();
    this.load();
  }

  openEvent(id: string): void {
    const event = this.events.find(item => item.id === id);
    if (!event || this.loading || this.busy) return;
    this.select(event);
    this.panel = 'details';
  }

  closePanel(panel: 'details' | 'volunteers', visible: boolean): void {
    if (!visible && this.panel === panel) this.panel = panel === 'volunteers' ? 'details' : null;
  }

  private clearBoard(): void {
    this.requestVersion++;
    this.loading = false;
    this.events = [];
    this.schedules = [];
    this.selected = undefined;
    this.schedule = undefined;
    this.panel = null;
    this.error = '';
  }

  private select(event: AgendaEvent): void {
    this.selected = event;
    this.schedule = this.schedules.find(schedule => schedule.event.id === event.id);
    this.arrival = this.schedule?.arrivalTime ?? '';
    this.notes = this.schedule?.notes ?? '';
  }

  private progress(schedule: Schedule): string {
    const active = schedule.assignments.filter(item => !item.replaced);
    const confirmed = active.filter(item => item.status === 'CONFIRMED').length;
    const pending = active.filter(item => item.status === 'PENDING' || item.status === 'SWAP_REQUESTED').length;
    return `${active.length} ${this.t.translate('schedule_assigned_count')} · ${confirmed} ${this.t.translate('schedule_confirmed_count')} · ${pending} ${this.t.translate('schedule_pending_count')}`;
  }

  save(after?: () => void): void {
    if (!this.selected || !this.ministryId || this.busy) return;
    this.run(this.api.save(this.selected.id,this.ministryId,this.arrival,this.notes), ({schedule}) => {
      this.replace(schedule);
      if (this.panel === 'details' && this.selected?.id === schedule.event.id) after?.();
    });
  }

  publish(): void {
    if (this.schedule) this.run(this.api.publish(this.schedule.id), ({schedule}) => this.replace(schedule));
  }

  openPicker(skillId: string | null = null, replaces: string | null = null): void {
    if (!this.schedule) { this.save(() => this.openPicker(skillId, replaces)); return; }
    this.skillId = skillId;
    this.replaces = replaces;
    this.query = '';
    this.panel = 'volunteers';
    this.findCandidates();
  }

  findCandidates(): void {
    if (!this.selected || !this.ministryId) return;
    const version = ++this.candidateVersion;
    this.pickerError = '';
    this.conflict = undefined;
    this.candidates = [];
    this.finding = true;
    this.api.eligible(this.selected.id,this.ministryId,this.skillId).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => { if (version === this.candidateVersion) this.finding = false; })).subscribe({
        next: data => { if (version === this.candidateVersion) this.candidates = data.candidates; },
        error: error => { if (version === this.candidateVersion) this.pickerError = agendaError(error); }
      });
  }

  pick(candidate: Candidate): void {
    if (!this.schedule || this.busy) return;
    this.busy = true;
    this.api.assign(this.schedule.id,candidate.id,this.skillId,this.replaces).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => this.busy = false)).subscribe({
        next: () => { this.closePanel('volunteers', false); this.load(); },
        error: error => { this.pickerError = agendaError(error); this.conflict = error.error?.conflict; }
      });
  }

  remove(id: string): void {
    this.run(this.api.remove(id), () => this.load());
  }

  cancel(): void {
    if (this.schedule) this.run(this.api.cancel(this.schedule.id), ({schedule}) => this.replace(schedule));
  }

  skillLabels(candidate: Candidate): string {
    return this.skills.filter(skill => candidate.skillIds.includes(skill.id)).map(skill => skill.name).join(' · ');
  }

  private get filtered(): Candidate[] {
    const query = this.query.toLocaleLowerCase().trim();
    return this.candidates.filter(candidate => candidate.name.toLocaleLowerCase().includes(query));
  }

  private replace(schedule: Schedule): void {
    if (this.ministryId !== schedule.ministry.id) return;
    this.schedules = [...this.schedules.filter(item => item.id !== schedule.id), schedule];
    if (this.selected?.id !== schedule.event.id) return;
    this.schedule = schedule;
    this.arrival = schedule.arrivalTime ?? '';
    this.notes = schedule.notes ?? '';
  }

  private run<T>(request: Observable<T>, after: (value: T) => void): void {
    this.busy = true;
    this.error = '';
    request.pipe(takeUntilDestroyed(this.destroy),finalize(() => this.busy = false)).subscribe({
      next: after, error: error => this.error = agendaError(error)
    });
  }
}
