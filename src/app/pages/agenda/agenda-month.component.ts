import { Component, input, output, computed, inject } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaEvent, AgendaOption, localDate } from './agenda.api';

@Component({
  selector: 'app-agenda-month',
  imports: [SharedCommonModule, DialogModule],
  templateUrl: './agenda-month.component.html',
  styleUrl: './agenda-month.component.scss'
})
export class AgendaMonthComponent {
  readonly t = inject(TranslateService);
  readonly month = input.required<Date>();
  readonly events = input<AgendaEvent[]>([]);
  readonly spaces = input<AgendaOption[]>([]);
  readonly selectedSpace = input<string | null>(null);
  view: 'month' | 'week' | 'list' = 'month';
  highlightFree = true;
  detailsOpen = false;
  detail?: AgendaEvent;
  readonly week = computed(() => {
    const selection = this.selected();
    const days = this.days();
    const index = selection ? days.findIndex(day => day?.key === selection) : days.findIndex(day => !!day);
    return days.slice(Math.floor(Math.max(index, 0) / 7) * 7, Math.floor(Math.max(index, 0) / 7) * 7 + 7);
  });
  readonly canRequest = input(false);
  readonly monthChange = output<Date>();
  readonly requestDay = output<Date>();
  readonly selected = input<string | null>(null);
  readonly selectedChange = output<string | null>();
  readonly weekdays = Array.from({length: 7}, (_, index) =>
    new Intl.DateTimeFormat(undefined, {weekday: 'short'}).format(new Date(2026, 11, 13 + index)));
  readonly monthLabel = computed(() => new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'}).format(this.month()));
  readonly days = computed(() => {
    const first = new Date(this.month().getFullYear(), this.month().getMonth(), 1);
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return Array.from({length: first.getDay() + length}, (_, index) => {
      const day = index - first.getDay() + 1;
      if (day < 1) return null;
      const date = new Date(first.getFullYear(), first.getMonth(), day);
      const key = localDate(date);
      const end = localDate(new Date(date.getFullYear(), date.getMonth(), day + 1)) + 'T00:00:00';
      return {day, date, key, events: this.events().filter(event => event.initialDate < end && event.finalDate > key + 'T00:00:00')};
    });
  });
  readonly dayEvents = computed(() => this.days().find(day => day?.key === this.selected())?.events ?? this.events());
  readonly windows = computed(() => {
    const key = this.selected();
    if (!key || this.canRequest()) return [];
    const options = this.spaces().filter(space => !this.selectedSpace() || space.id === this.selectedSpace());
    const rows = this.dayEvents();
    return options.map(space => {
      const reserved = rows.filter(event => event.reserveAllSpaces || event.spaceId === space.id)
        .map(event => [
          event.initialDate.startsWith(key) ? event.initialDate.slice(11,16) : '00:00',
          event.finalDate.startsWith(key) ? event.finalDate.slice(11,16) : '24:00'
        ]).sort((first, second) => first[0].localeCompare(second[0]));
      const free: string[] = [];
      let cursor = '00:00';
      for (const [start,end] of reserved) {
        if (cursor < start) free.push(cursor + '–' + start);
        if (cursor < end) cursor = end;
      }
      if (cursor < '24:00') free.push(cursor + '–24:00');
      return {space, free};
    });
  });

  show(event: AgendaEvent): void {
    this.detail = event;
    this.detailsOpen = true;
  }

  changeView(view: 'month' | 'week' | 'list'): void {
    this.view = view;
    if (view !== 'week') this.selectedChange.emit(null);
  }

  move(offset: number): void {
    const current = this.month();
    if (this.view === 'week') {
      const cursor = this.selected() ? new Date(this.selected() + 'T12:00:00') : new Date(current.getFullYear(), current.getMonth(), 1);
      cursor.setDate(cursor.getDate() + offset * 7);
      if (cursor.getMonth() !== current.getMonth()) this.monthChange.emit(cursor);
      this.selectedChange.emit(localDate(cursor));
      return;
    }
    this.selectedChange.emit(null);
    this.monthChange.emit(new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  select(day: {date: Date; key: string; events: AgendaEvent[]}): void {
    this.selectedChange.emit(day.key);
    if (!day.events.length && this.canRequest()) this.requestDay.emit(day.date);
  }
}
