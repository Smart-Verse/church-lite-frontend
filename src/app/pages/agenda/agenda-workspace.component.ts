import { Location } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DialogModule } from 'primeng/dialog';
import { catchError, EMPTY, finalize, Observable, Subject, switchMap, timer } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaApi, AgendaConflict, AgendaDraft, AgendaRequest, MemberAgendaBoard, agendaError, localDate, localDateTime } from './agenda.api';
import { AgendaMonthComponent } from './agenda-month.component';

@Component({
  selector: 'app-agenda-workspace',
  imports: [SharedCommonModule, AgendaMonthComponent, DialogModule, BreadcrumbModule, RouterLink, ToggleSwitchModule],
  templateUrl: './agenda-workspace.component.html',
  styleUrl: './agenda-workspace.component.scss'
})
export class AgendaWorkspaceComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly approvalDesk = inject(ActivatedRoute).snapshot.data['approvalDesk'] === true;
  private readonly api = inject(AgendaApi);
  private readonly location = inject(Location);
  private readonly destroy = inject(DestroyRef);
  private readonly reloadBoard = new Subject<void>();
  private readonly draftChanges = new Subject<AgendaDraft | null>();
  readonly weekdays = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'].map((value, index) => ({
    value, label: new Intl.DateTimeFormat(undefined, {weekday:'short'}).format(new Date(2026, 11, 13 + index))
  }));

  board?: MemberAgendaBoard;
  month = new Date();
  selected: string | null = null;
  space: string | null = null;
  tab: 'events' | 'mine' | 'pending' = this.approvalDesk ? 'mine' : 'events';
  requests: AgendaRequest[] = [];
  pending: AgendaRequest[] = [];
  loading = false;
  busy = false;
  error = '';
  copied = false;

  requestOpen = false;
  initial: Date | null = null;
  final: Date | null = null;
  until: Date | null = null;
  ministry: string | null = null;
  eventType: string | null = null;
  requestSpace: string | null = null;
  reserveAll = false;
  publicEvent = true;
  description = '';
  recurring = false;
  days: string[] = [];
  conflicts: AgendaConflict[] = [];
  occurrences = 0;
  checking = false;
  draftError = '';
  reject?: AgendaRequest;
  reason = '';
  rejectOpen = false;

  ngOnInit(): void {
    this.reloadBoard.pipe(switchMap(() => {
      this.loading = true;
      this.error = '';
      return this.api.board(this.month, this.space).pipe(
        catchError(error => { this.error = agendaError(error); return EMPTY; }),
        finalize(() => this.loading = false)
      );
    }), takeUntilDestroyed(this.destroy)).subscribe(board => {
      const firstLoad = !this.board;
      this.board = board;
      if (this.approvalDesk && (firstLoad || this.tab === 'pending' && !board.isAgendaApprover)) {
        this.showTab(board.isAgendaApprover ? 'pending' : 'mine');
      }
    });
    this.draftChanges.pipe(switchMap(draft => draft
      ? timer(280).pipe(switchMap(() => this.api.check(draft)), catchError(error => {
        this.checking = false;
        this.draftError = agendaError(error);
        return EMPTY;
      })) : EMPTY), takeUntilDestroyed(this.destroy)).subscribe(preview => {
      this.conflicts = preview.conflicts;
      this.occurrences = preview.occurrences;
      this.checking = false;
    });
    this.load();
  }

  load(): void { this.reloadBoard.next(); }

  async copyPublicLink(): Promise<void> {
    if (!this.board?.publicToken) return;
    const path = this.location.prepareExternalUrl('/public-agenda/' + this.board.publicToken);
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      this.copied = true;
    } catch {
      this.error = 'agenda_copy_error';
    }
  }


  chooseMonth(value: Date): void {
    this.month = value;
    this.load();
  }

  loadTab(): void {
    this.error = '';
    const tab = this.tab;
    const request = tab === 'mine' ? this.api.mine() : tab === 'pending' ? this.api.pending() : undefined;
    request?.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => tab === 'mine' ? this.requests = response.requests : this.pending = response.requests,
      error: error => this.error = agendaError(error)
    });
  }

  showTab(tab: 'events' | 'mine' | 'pending'): void {
    this.tab = tab;
    this.loadTab();
  }

  openRequest(date = new Date()): void {
    this.initial = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 19);
    this.final = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 20);
    this.ministry = this.board?.ledMinistries.length === 1 ? this.board.ledMinistries[0].id : null;
    this.eventType = null;
    this.requestSpace = this.space;
    this.until = null;
    this.days = [];
    this.recurring = false;
    this.description = '';
    this.reserveAll = false;
    this.publicEvent = true;
    this.requestOpen = true;
    this.check();
  }

  check(): void {
    const draft = this.draft();
    this.checking = !!draft;
    this.occurrences = 0;
    this.conflicts = [];
    this.draftError = '';
    this.draftChanges.next(draft);
  }

  toggleDay(day: string): void {
    this.days = this.days.includes(day) ? this.days.filter(value => value !== day) : [...this.days, day];
    this.check();
  }

  get canSend(): boolean {
    return !!this.draft() && !this.checking && this.occurrences > 0 && !this.conflicts.some(conflict => !conflict.pending);
  }

  send(): void {
    const draft = this.draft();
    if (!draft || !this.canSend || this.busy) return;
    this.run(this.api.request(draft), () => {
      this.requestOpen = false;
      this.showTab('mine');
      this.load();
    }, true);
  }

  review(item: AgendaRequest, approve: boolean): void {
    if (!approve) {
      this.reject = item;
      this.reason = '';
      this.rejectOpen = true;
      return;
    }
    this.run(this.api.review(item, 'APPROVED', null), () => { this.loadTab(); this.load(); });
  }

  submitRejection(): void {
    if (!this.reject || !this.reason.trim()) return;
    this.run(this.api.review(this.reject, 'REJECTED', this.reason.trim()), () => {
      this.rejectOpen = false;
      this.loadTab();
      this.load();
    });
  }

  cancel(item: AgendaRequest): void {
    this.run(this.api.cancel(item.id), () => this.loadTab());
  }

  private draft(): AgendaDraft | null {
    if (!this.requestOpen || !this.eventType || (!this.ministry && !this.board?.isAgendaApprover)
      || (!this.reserveAll && !this.requestSpace) || !this.initial || !this.final || this.final <= this.initial
      || (this.recurring && (!this.until || !this.days.length))) return null;
    return {eventTypeId:this.eventType, ministryId:this.ministry, spaceId:this.requestSpace,
      reserveAllSpaces:this.reserveAll, publicEvent:this.publicEvent, description:this.description,
      initialDate:localDateTime(this.initial), finalDate:localDateTime(this.final),
      recurrenceDays:this.recurring ? this.days.join(',') : null,
      recurrenceEndDate:this.recurring && this.until ? localDate(this.until) : null};
  }

  private run<T>(request: Observable<T>, after: () => void, inDraft = false): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    request.pipe(finalize(() => this.busy = false), takeUntilDestroyed(this.destroy)).subscribe({
      next: after,
      error: error => inDraft ? this.draftError = agendaError(error) : this.error = agendaError(error)
    });
  }
}
