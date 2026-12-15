import { Component, computed, inject, input, output } from '@angular/core';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaEvent, localDate } from '../agenda/agenda.api';

export interface ScheduleWeekCard {
  id: string;
  event: AgendaEvent;
  state: string;
  stateLabel: string;
  summary?: string;
  color?: string;
}

export function shiftDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function startOfWeek(date: Date): Date {
  return shiftDays(date, -((date.getDay() + 6) % 7));
}

@Component({
  selector: 'app-schedule-week',
  imports: [SharedCommonModule],
  templateUrl: './schedule-week.component.html',
  styleUrl: './schedule-week.component.scss'
})
export class ScheduleWeekComponent {
  readonly t = inject(TranslateService);
  readonly week = input.required<Date>();
  readonly cards = input.required<ScheduleWeekCard[]>();
  readonly loading = input(false);
  readonly emptyLabel = input('agenda_no_events');
  readonly weekChange = output<Date>();
  readonly cardOpen = output<string>();

  protected readonly days = computed(() => {
    const first = startOfWeek(this.week());
    const ordered = [...this.cards()].sort((a, b) => a.event.initialDate.localeCompare(b.event.initialDate));
    const today = localDate(new Date());
    return Array.from({length: 7}, (_, offset) => {
      const date = shiftDays(first, offset);
      const key = localDate(date);
      return {date, key, today: key === today, cards: ordered.filter(card => card.event.initialDate.slice(0, 10) === key)};
    });
  });

  protected readonly hasCards = computed(() => this.days().some(day => day.cards.length > 0));

  protected get weekLabel(): string {
    return new Intl.DateTimeFormat(this.t.currentLanguage(), {day: 'numeric', month: 'short', year: 'numeric'})
      .formatRange(startOfWeek(this.week()), shiftDays(startOfWeek(this.week()), 6));
  }

  protected weekday(date: Date): string {
    return new Intl.DateTimeFormat(this.t.currentLanguage(), {weekday: 'long'}).format(date);
  }

  protected navigate(weeks: number): void {
    this.weekChange.emit(shiftDays(this.week(), weeks * 7));
  }

  protected goToCurrentWeek(): void {
    this.weekChange.emit(startOfWeek(new Date()));
  }
}
