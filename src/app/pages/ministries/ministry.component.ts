import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { catchError, finalize, map, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { CrudService } from '../../shared/services/crud/crud.service';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';

interface LeaderOption {
  id: string;
  name: string;
}

interface MinistryDetails {
  name: string;
  description: string | null;
  color: string;
  active: boolean;
}

interface MinistryRecord extends MinistryDetails {
  members: {personMember: {id: string; person: {name: string}}}[];
}

@Component({
  selector: 'app-ministry',
  imports: [SharedCommonModule, BreadcrumbModule, ColorPickerModule, ToggleSwitchModule],
  templateUrl: './ministry.component.html',
  styleUrl: './ministry.component.scss'
})
export class MinistryComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly listRoute = '/home/register/ministries';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly crud = inject(CrudService);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  readonly id = this.route.snapshot.paramMap.get('id');

  details: MinistryDetails = {name: '', description: '', color: '#7c3aed', active: true};
  leaders: LeaderOption[] = [];
  leaderSelection: LeaderOption | string | null = null;
  loading = false;
  saving = false;
  loadFailed = false;
  error = '';
  leaderSearchFeedback = '';

  readonly searchLeaders = (query: string) => {
    this.leaderSearchFeedback = '';
    return this.http.get<{members: LeaderOption[]}>('getEligibleMinistryLeaders', {
      params: {search: query.trim()}
    }).pipe(
      map(({members}) => {
        const candidates = members.filter(candidate => !this.leaders.some(leader => leader.id === candidate.id));
        if (!candidates.length) this.leaderSearchFeedback = members.length
          ? 'ministry_leader_search_already_added' : 'ministry_leader_search_empty';
        return candidates;
      }),
      catchError((error: HttpErrorResponse) => {
        this.leaderSearchFeedback = error.error?.message === 'permission_access_denied'
          ? 'permission_access_denied' : 'ministry_leader_search_failed';
        return of([]);
      })
    );
  };

  ngOnInit(): void {
    if (!this.id) return;
    this.loading = true;
    this.crud.onGet('ministry', this.id)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
        next: ({name, description, color, active, members}: MinistryRecord) => {
          this.details = {name, description, color, active};
          this.leaders = members.map(({personMember}) => ({id: personMember.id, name: personMember.person.name}));
        },
        error: (error: HttpErrorResponse) => {
          this.loadFailed = true;
          this.error = this.errorKey(error);
        }
      });
  }

  addLeader(): void {
    const leader = this.leaderSelection;
    if (!leader || typeof leader === 'string') return;
    if (!this.leaders.some(entry => entry.id === leader.id)) this.leaders = [...this.leaders, leader];
    this.leaderSelection = null;
  }

  removeLeader(id: string): void {
    this.leaders = this.leaders.filter(leader => leader.id !== id);
    this.leaderSearchFeedback = '';
  }

  cancel(): void {
    void this.router.navigateByUrl(this.listRoute);
  }

  save(): void {
    if (this.loading || this.saving || this.loadFailed) return;
    const name = this.details.name.trim();
    if (!name) {
      this.error = 'ministry_name_invalid';
      return;
    }
    const color = '#' + this.details.color.replace(/^#/, '');
    if (!/^#[a-f0-9]{6}$/i.test(color)) {
      this.error = 'ministry_color_invalid';
      return;
    }

    this.error = '';
    this.saving = true;
    const payload = {
      ...this.details, name, color, members: this.leaders.map(leader => ({personMember: {id: leader.id}}))
    };
    const request = this.id ? this.crud.onUpdate('ministry', this.id, payload) : this.crud.onSave('ministry', payload);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate('common_message_success')});
        void this.router.navigateByUrl(this.listRoute);
      },
      error: (error: HttpErrorResponse) => this.error = this.errorKey(error)
    });
  }

  private errorKey(error: HttpErrorResponse): string {
    const key = error.error?.message;
    return typeof key === 'string' && key.startsWith('ministry_') ? key : 'ministry_request_error';
  }
}
