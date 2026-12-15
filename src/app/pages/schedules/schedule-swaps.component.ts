import { Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Observable } from 'rxjs';
import { DialogModule } from 'primeng/dialog';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { agendaError } from '../agenda/agenda.api';
import { Candidate, ScheduleApi, Swap } from './schedule.api';

@Component({
  selector: 'app-schedule-swaps',
  imports: [SharedCommonModule, DialogModule],
  templateUrl: './schedule-swaps.component.html',
  styleUrl: './schedule-swaps.component.scss'
})
export class ScheduleSwapsComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly managersOnly = input(false);
  private readonly api = inject(ScheduleApi);
  private readonly destroy = inject(DestroyRef);
  swaps: Swap[] = [];
  candidates: Candidate[] = [];
  review?: Swap;
  reviewOpen = false;
  approve = false;
  targetId: string | null = null;
  note = '';
  busy = false;
  error = '';

  get invites() { return this.swaps.filter(item => item.canRespond); }
  get awaitingReview() { return this.swaps.filter(item => item.canReview); }
  get requests() { return this.swaps.filter(item => item.mine); }

  ngOnInit(): void { this.load(); }

  load(): void {
    this.run(this.api.mine(), ({swaps}) => this.swaps = swaps);
  }

  reply(swap: Swap, accept: boolean): void {
    this.run(this.api.peer(swap.id,accept), () => this.load());
  }

  openReview(swap: Swap, approve: boolean): void {
    this.review = swap;
    this.approve = approve;
    this.targetId = null;
    this.note = '';
    this.error = '';
    this.candidates = [];
    this.reviewOpen = true;
    if (approve && !swap.target) this.run(this.api.swapCandidates(swap.assignmentId), ({candidates}) => this.candidates = candidates);
  }

  submit(): void {
    if (!this.review || this.approve && !this.review.target && !this.targetId) return;
    this.run(this.api.review(this.review.id,this.approve,this.targetId,this.note), () => {
      this.reviewOpen = false;
      this.load();
    });
  }

  private run<T>(request: Observable<T>, after: (value: T) => void): void {
    this.error = '';
    this.busy = true;
    request.pipe(takeUntilDestroyed(this.destroy),finalize(() => this.busy = false)).subscribe({
      next: after, error: error => this.error = agendaError(error)
    });
  }
}
