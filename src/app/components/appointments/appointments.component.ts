import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { FieldsService } from '../../shared/services/fields/fields.service';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { Appointment, AppointmentsService, EventType } from '../../services/appointments/appointments.service';
import { UserConfigurationService } from '../../services/user-configuration/user-configuration.service';
import { AgendaApi, AgendaOption, agendaError } from '../../pages/agenda/agenda.api';
import { AppointmentsConfig } from './appointments.config';

@Component({
  selector: 'app-appointments',
  imports: [SharedCommonModule, BreadcrumbModule, ToggleSwitchModule],
  templateUrl: './appointments.component.html',
  styleUrl: './appointments.component.scss'
})
export class AppointmentsComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly agenda = inject(AgendaApi);
  private readonly appointments = inject(AppointmentsService);
  private readonly users = inject(UserConfigurationService);
  private readonly fields = inject(FieldsService);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly configuration = new AppointmentsConfig();
  private readonly params = this.route.snapshot.queryParamMap;
  private readonly id = this.route.snapshot.paramMap.get('id');
  private original?: Appointment;
  readonly isExisting = !!this.id;
  readonly formGroup: FormGroup = this.fields.onCreateFormBuiderDynamic(this.configuration.fields);
  readonly calendarRoute = '/home/scheduler';
  readonly calendarParams = {
    calendarDate: this.params.get('calendarDate'),
    calendarView: this.params.get('calendarView'),
    calendarSpace: this.params.get('calendarSpace')
  };
  readonly weekDays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  get weekdayLabels(): string[] {
    const formatter = new Intl.DateTimeFormat(this.t.currentLanguage(), {weekday: 'short'});
    return this.weekDays.map((_, index) => formatter.format(new Date(2026, 0, 4 + index)));
  }

  readonly selectedWeekDays = new Set<string>();
  eventTypes: EventType[] = [];
  spaces: AgendaOption[] = [];
  ministries: AgendaOption[] = [];
  canBook = false;
  loading = true;
  saving = false;
  loadFailed = false;
  error = '';

  ngOnInit(): void {
    forkJoin({
      eventTypes: this.appointments.getEventTypes(),
      appointment: this.id ? this.appointments.getAppointment(this.id) : of(null),
      agenda: this.agenda.board(new Date()).pipe(catchError(() => of(undefined))),
      user: this.id ? of(null) : this.users.getUser()
    }).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: ({eventTypes, appointment, agenda, user}) => {
        this.eventTypes = eventTypes.contents;
        this.spaces = agenda?.spaces ?? [];
        this.ministries = agenda?.ledMinistries ?? [];
        this.canBook = !appointment || !!agenda?.isAgendaApprover;
        if (appointment) {
          this.original = appointment;
          this.formGroup.patchValue({
            ...appointment,
            eventsType: this.eventTypes.find(type => type.id === appointment.eventsType?.id) ?? appointment.eventsType,
            churchSpace: this.spaces.find(space => space.id === appointment.churchSpace?.id) ?? appointment.churchSpace,
            ministry: this.ministries.find(ministry => ministry.id === appointment.ministry?.id) ?? appointment.ministry,
            initialDate: this.toDate(appointment.initialDate),
            finalDate: this.toDate(appointment.finalDate),
            recurrenceEndDate: this.toDate(appointment.recurrenceEndDate)
          });
          (appointment.recurrenceDays ?? '').split(',').filter(Boolean).forEach(day => this.selectedWeekDays.add(day));
          return;
        }
        const start = this.toDate(this.params.get('initialDate')) ?? new Date(new Date().setMinutes(0, 0, 0));
        const end = this.toDate(this.params.get('finalDate'));
        this.formGroup.patchValue({
          userConfiguration: user?.output?.id ? {id: user.output.id} : null,
          churchSpace: this.spaces.find(space => space.id === this.calendarParams.calendarSpace) ?? null,
          approvalStatus: 'PENDING_APPROVAL',
          publicEvent: true,
          initialDate: start,
          finalDate: end && end > start ? end : new Date(start.getTime() + 3600000),
          status: 'SCHEDULED',
          recurrenceType: 'NONE'
        });
        if (!this.eventTypes.length) {
          this.loadFailed = true;
          this.error = 'scheduler_no_event_types';
        }
      },
      error: error => {
        this.loadFailed = true;
        this.error = agendaError(error);
      }
    });
  }

  get weekly(): boolean { return this.formGroup.get('recurrenceType')?.value === 'WEEKLY'; }

  toggleWeekDay(day: string, checked: boolean): void {
    checked ? this.selectedWeekDays.add(day) : this.selectedWeekDays.delete(day);
  }

  onSave(): void {
    if (this.loading || this.saving || this.loadFailed) return;
    if (!this.formGroup.valid) {
      this.error = 'scheduler_event_required';
      this.fields.verifyIsValid();
      return;
    }
    if (this.formGroup.value.finalDate <= this.formGroup.value.initialDate) {
      this.error = 'agenda_dates_invalid';
      return;
    }
    if (this.weekly && (!this.formGroup.value.recurrenceEndDate || !this.selectedWeekDays.size)) {
      this.error = 'scheduler_recurrence_required';
      return;
    }
    const value = this.configuration.convertToDTO(this.formGroup, [...this.selectedWeekDays]);
    if (this.isExisting) {
      this.submit(this.appointments.update(value), 'common_message_success');
    } else {
      this.submit(this.appointments.create(value).pipe(map(response => {
        if (!response.body?.appointments?.length) throw new Error('Invalid appointment response');
        return response.body;
      })), 'agenda_submitted');
    }
  }

  backToCalendar(): void {
    void this.router.navigate([this.calendarRoute], {queryParams: this.calendarParams});
  }

  cancelEvent(): void {
    if (this.original && !this.saving) {
      this.submit(this.appointments.update({...this.original, status: 'CANCELLED'}), 'common_message_success');
    }
  }

  deleteEvent(): void {
    if (this.id && this.original && !this.saving) {
      this.submit(this.appointments.delete(this.id), 'common_message_success');
    }
  }

  private submit(request: Observable<unknown>, message: string): void {
    this.error = '';
    this.saving = true;
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.toast.success({summary: this.t.translate('scheduler'), detail: this.t.translate(message)});
        this.backToCalendar();
      },
      error: error => this.error = agendaError(error)
    });
  }

  private toDate(value?: string | null): Date | null {
    if (!value) return null;
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
}
