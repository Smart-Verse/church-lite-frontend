import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThemeService } from '../../shared/services/theme/theme.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, switchMap } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaApi, AgendaBoard, agendaError } from './agenda.api';
import { AgendaMonthComponent } from './agenda-month.component';

@Component({
  selector: 'app-public-agenda',
  imports: [SharedCommonModule, AgendaMonthComponent, RouterLink],
  template: `
    <main>
      <header>
        <div><h1>{{ board?.churchName || t.translate('agenda_title') }}</h1><p>{{ t.translate('agenda_public_title') }}</p></div>
        <div class="actions">
          <p-button [icon]="dark ? 'pi pi-sun' : 'pi pi-moon'" [text]="true"
                    [ariaLabel]="t.translate('agenda_toggle_theme')" (onClick)="toggleTheme()" />
          <a routerLink="/login">{{ t.translate('agenda_member_login') }}</a>
        </div>
      </header>
      <app-loading [showLoading]="loading" />
      @if (error) { <p role="alert">{{ t.translate(error) }}</p> }
      @if (board) {
        @if (board.spaces.length) {
          <app-dropdown [label]="t.translate('agenda_space')" [options]="board.spaces" optionLabel="name" optionValue="id"
                        [ngModel]="space" (ngModelChange)="space = $event; load()" />
        }
        <app-agenda-month [month]="month" (monthChange)="month = $event; load()" [events]="board.events" [spaces]="board.spaces" [selectedSpace]="space" [(selected)]="selected" />
      }
    </main>
  `,
  styles: `
    main { max-width:68rem; margin-inline:auto; padding:clamp(1rem,4vw,2rem); display:grid; gap:1rem; }
    h1,p { margin:0; }
    p { color:var(--p-text-muted-color); }
    header,.actions { display:flex; justify-content:space-between; align-items:center; gap:.6rem; flex-wrap:wrap; }
    a { color:var(--p-primary-color); }
    app-dropdown { max-width:23rem; margin-top:.65rem; }
  `
})
export class PublicAgendaComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(AgendaApi);
  private readonly theme = inject(ThemeService);
  private readonly destroy = inject(DestroyRef);
  private readonly token = inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '';
  private readonly reload = new Subject<void>();
  month = new Date();
  selected: string | null = null;
  space: string | null = null;
  board?: AgendaBoard & {churchName: string};
  error = '';
  loading = false;
  dark = false;

  ngOnInit(): void {
    this.reload.pipe(switchMap(() => {
      this.error = '';
      this.loading = true;
      return this.api.publicBoard(this.token, this.month, this.space).pipe(catchError(error => {
        this.board = undefined;
        this.error = agendaError(error);
        return EMPTY;
      }), finalize(() => this.loading = false));
    }), takeUntilDestroyed(this.destroy)).subscribe(board => this.board = board);
    this.load();
  }

  load(): void { this.reload.next(); }

  toggleTheme(): void {
    this.dark = !this.dark;
    this.theme.onConfigurationTheme(this.dark ? 'DARK' : 'LIGHT');
  }
}
