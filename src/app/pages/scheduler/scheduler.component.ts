import {Component, HostListener, OnInit, inject} from '@angular/core';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {AgendaApi, MemberAgendaBoard, localDateTime} from '../agenda/agenda.api';
import {catchError, forkJoin, of} from 'rxjs';
import {BreadcrumbModule} from "primeng/breadcrumb";
import {MenuItem} from "primeng/api";
import {DayPilot, DayPilotModule} from '@daypilot/daypilot-lite-angular';
import {BaseComponent} from '../../shared/common/base-component/base-component';
import {SharedCommonModule} from '../../shared/common/shared-common.module';
import {TranslateService} from '../../shared/services/translate/translate.service';
import {ToastService} from '../../shared/services/toast/toast.service';
import {
  Appointment,
  AppointmentsService,
  EventType
} from '../../services/appointments/appointments.service';

@Component({
  selector: 'app-scheduler',
  imports: [SharedCommonModule, DayPilotModule, BreadcrumbModule, RouterLink],
  templateUrl: './scheduler.component.html',
  styleUrl: './scheduler.component.scss'
})
export class SchedulerComponent extends BaseComponent implements OnInit {
  private readonly agendaApi = inject(AgendaApi);
  agenda?: MemberAgendaBoard;
  selectedSpace: string | null = null;

  filterSpace(spaceId: string | null): void {
    this.selectedSpace = spaceId;
    this.refreshCalendar();
  }

  private appointments: Appointment[] = [];
  private eventTypes: EventType[] = [];
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly breadcrumbHome: MenuItem = {icon: "pi pi-home", routerLink: "/home/dashboard"};
  readonly breadcrumbItems: MenuItem[] = [{label: this.translateService.translate("scheduler")}];

  get totalAppointments(): number {
    return this.appointments.filter(item => item.status !== "CANCELLED").length;
  }

  get upcomingAppointments(): number {
    const now = new Date();
    const limit = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return this.appointments.filter(item => {
      const date = new Date(item.initialDate);
      return item.status !== "CANCELLED" && date >= now && date <= limit;
    }).length;
  }

  get availableEventTypes(): EventType[] {
    return this.eventTypes.slice(0, 6);
  }

  calendarView: "Month" | "Week" | "Day" = "Month";
  calendarDate = DayPilot.Date.today().toString("yyyy-MM-dd");
  dayPilotEvents: DayPilot.EventData[] = [];

  monthConfig: DayPilot.MonthConfig = {
    locale: "pt-br", eventHeight: 26, cellHeaderHeight: 32, headerHeight: 38, eventBorderRadius: 6,
    timeRangeSelectedHandling: "Enabled", eventMoveHandling: "Update", eventResizeHandling: "Update",
    onTimeRangeSelected: args => this.openDayPilotRange(args.start, args.end, true),
    onEventClick: args => this.openDayPilotEvent(args.e.id()),
    onEventMoved: args => this.updateDayPilotEvent(args.e.id(), args.newStart, args.newEnd),
    onEventResized: args => this.updateDayPilotEvent(args.e.id(), args.newStart, args.newEnd)
  };

  dayConfig: DayPilot.CalendarConfig = {
    viewType: "Week", locale: "pt-br", timeFormat: "Clock24Hours", businessBeginsHour: 6, businessEndsHour: 23,
    cellDuration: 30, cellHeight: 28, height: 610, headerHeight: 42, eventBorderRadius: 7, durationBarVisible: false,
    timeRangeSelectedHandling: "Enabled", eventMoveHandling: "Update", eventResizeHandling: "Update",
    onTimeRangeSelected: args => this.openDayPilotRange(args.start, args.end),
    onEventClick: args => this.openDayPilotEvent(args.e.id()),
    onEventMoved: args => this.updateDayPilotEvent(args.e.id(), args.newStart, args.newEnd),
    onEventResized: args => this.updateDayPilotEvent(args.e.id(), args.newStart, args.newEnd)
  };

  get calendarTitle(): string {
    const date = new Date(this.calendarDate + "T12:00:00");
    if (this.calendarView === "Day") return new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric"
    }).format(date);
    if (this.calendarView === "Week") {
      const start = new Date(date);
      start.setDate(date.getDate() - date.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return start.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short"
      }) + " – " + end.toLocaleDateString("pt-BR", {day: "2-digit", month: "short", year: "numeric"});
    }
    return new Intl.DateTimeFormat("pt-BR", {month: "long", year: "numeric"}).format(date);
  }


  constructor(
    public readonly translateService: TranslateService,
    private readonly appointmentsService: AppointmentsService,
    private readonly toast: ToastService
  ) {
    super();
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const date = params.get('calendarDate');
    const view = params.get('calendarView');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))) this.calendarDate = date;
    if (view === 'Month' || view === 'Week' || view === 'Day') this.calendarView = view;
    this.selectedSpace = params.get('calendarSpace');
    this.syncDayPilotView();
    this.load();
  }

  setCalendarView(view: "Month" | "Week" | "Day"): void {
    this.calendarView = view;
    this.syncDayPilotView();
  }

  moveCalendar(direction: -1 | 1): void {
    const date = new Date(this.calendarDate + "T12:00:00");
    if (this.calendarView === "Month") date.setMonth(date.getMonth() + direction);
    else date.setDate(date.getDate() + direction * (this.calendarView === "Week" ? 7 : 1));
    this.calendarDate = this.toDateKey(date);
    this.syncDayPilotView();
  }

  goToToday(): void {
    this.calendarDate = this.toDateKey(new Date());
    this.syncDayPilotView();
  }

  private syncDayPilotView(): void {
    this.monthConfig = {...this.monthConfig, startDate: this.calendarDate};
    this.dayConfig = {
      ...this.dayConfig,
      startDate: this.calendarDate,
      viewType: this.calendarView === "Day" ? "Day" : "Week"
    };
  }

  private openDayPilotRange(start: DayPilot.Date, end: DayPilot.Date, allDay = false): void {
    const initialDate = start.toDateLocal();
    const finalDate = end.toDateLocal();
    if (allDay) {
      initialDate.setHours(9, 0, 0, 0);
      finalDate.setTime(initialDate.getTime() + 60 * 60 * 1000);
    }
    this.openAppointment('new', initialDate, finalDate);
  }

  private openDayPilotEvent(id: string | number): void {
    const appointment = this.appointments.find(item => String(item.id) === String(id));
    if (appointment?.id) this.openAppointment(appointment.id);
  }

  private updateDayPilotEvent(id: string | number, start: DayPilot.Date, end: DayPilot.Date): void {
    const current = this.appointments.find(item => String(item.id) === String(id));
    if (!current) return;
    const appointment = {
      ...current,
      initialDate: localDateTime(start.toDateLocal()),
      finalDate: localDateTime(end.toDateLocal())
    };
    this.showLoading = true;
    this.appointmentsService.update(appointment).subscribe({
      next: () => this.load(),
      error: error => {
        this.showLoading = false;
        this.showError(error, "Não foi possível reagendar o compromisso");
        this.refreshCalendar();
      }
    });
  }

  private toDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  newAppointment(): void {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    this.openAppointment('new', start, end);
  }

  private load(): void {
    this.showLoading = true;
    forkJoin({
      agenda: this.agendaApi.board(new Date()).pipe(catchError(() => of(undefined))),
      appointments: this.appointmentsService.getAppointments().pipe(
        catchError(error => {
          this.showError(error, 'Não foi possível carregar os compromissos');
          return of({contents: [] as Appointment[]});
        })
      ),
      eventTypes: this.appointmentsService.getEventTypes().pipe(
        catchError(error => {
          this.showError(error, 'Não foi possível carregar os tipos de evento');
          return of({contents: [] as EventType[]});
        })
      )
    }).subscribe(result => {
      this.agenda = result.agenda;
      this.appointments = (result.appointments?.contents ?? [])
        .filter(event => !event.approvalStatus || event.approvalStatus === 'APPROVED');
      this.eventTypes = result.eventTypes?.contents ?? [];
      this.refreshCalendar();
      this.showLoading = false;
    });
  }

  private refreshCalendar(): void {
    this.dayPilotEvents = this.appointments
      .filter(event => !this.selectedSpace || event.reserveAllSpaces || event.churchSpace?.id === this.selectedSpace)
      .map(appointment => ({
      id: appointment.id!,
      text: appointment.status === "CANCELLED" ? "Cancelado: " + (appointment.eventsType?.name ?? "Evento") : (appointment.eventsType?.name ?? "Evento"),
      start: appointment.initialDate,
      end: appointment.finalDate,
      backColor: appointment.status === "CANCELLED" ? "#6b7280" : (appointment.eventsType?.color || "#8b5cf6"),
      borderColor: "transparent",
      fontColor: "#ffffff",
      cssClass: appointment.status === "CANCELLED" ? "scheduler-event--cancelled" : ""
    }));
    this.syncDayPilotView();
  }

  private openAppointment(id: string, start?: Date, end?: Date): void {
    void this.router.navigate(['/home/scheduler', id], {
      queryParams: {
        calendarDate: this.calendarDate,
        calendarView: this.calendarView,
        calendarSpace: this.selectedSpace,
        initialDate: start ? localDateTime(start) : null,
        finalDate: end ? localDateTime(end) : null
      }
    });
  }

  private showError(error: any, fallback: string): void {
    this.toast.error({
      summary: 'Agenda',
      detail: error?.error?.message ?? fallback
    });
  }

}
