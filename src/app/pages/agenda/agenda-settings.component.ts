import { Location } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize, forkJoin, map, Observable } from 'rxjs';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaApi, AgendaApprover, AgendaOption, PublicAgendaLink, agendaError } from './agenda.api';

@Component({
  selector: 'app-agenda-settings',
  imports: [SharedCommonModule, BreadcrumbModule, RouterLink, ToggleSwitchModule],
  templateUrl: './agenda-settings.component.html',
  styleUrl: './agenda-settings.component.scss'
})
export class AgendaSettingsComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(AgendaApi);
  private readonly location = inject(Location);
  private readonly destroy = inject(DestroyRef);
  link?: PublicAgendaLink;
  approvers: AgendaApprover[] = [];
  isPastor = false;
  loaded = false;
  person: AgendaOption | null = null;
  busy = false;
  copied = false;
  confirmRotate = false;
  error = '';

  readonly searchApprovers = (search: string) => this.api.eligibleApprovers(search).pipe(map(result => result.members));

  ngOnInit(): void {
    this.run(forkJoin({link:this.api.link(), roles:this.api.approvers()}), ({link, roles}) => {
      this.link = link;
      this.approvers = roles.approvers;
      this.isPastor = roles.isPastor;
      this.loaded = true;
    });
  }

  get url(): string {
    return this.link ? new URL(this.location.prepareExternalUrl('/public-agenda/' + this.link.token), window.location.origin).href : '';
  }

  enable(value: boolean): void { this.run(this.api.setPublic(value), link => this.link = link); }
  rotate(): void { this.run(this.api.rotate(), link => { this.link = link; this.confirmRotate = false; this.copied = false; }); }
  appoint(): void {
    if (!this.person?.id || !this.isPastor) return;
    this.run(this.api.appoint(this.person.id), ({approver}) => {
      this.person = null;
      this.approvers = [...this.approvers.filter(item => item.id !== approver.id), approver];
    });
  }

  revoke(id: string): void {
    this.run(this.api.revoke(id), () => this.approvers = this.approvers.filter(item => item.id !== id));
  }

  async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.url); this.copied = true; }
    catch { this.error = 'agenda_copy_error'; }
  }

  private run<T>(request: Observable<T>, after: (value: T) => void): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy = false)).subscribe({
      next: after, error: error => this.error = agendaError(error)
    });
  }
}
