import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { CrudService } from '../../shared/services/crud/crud.service';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { agendaError } from './agenda.api';

interface ChurchSpace {
  id?: string;
  name: string;
  description: string | null;
  capacity: number | null;
  color: string;
  active: boolean;
}

@Component({
  selector: 'app-church-space',
  imports: [SharedCommonModule, BreadcrumbModule, ColorPickerModule, RouterLink, ToggleSwitchModule],
  templateUrl: './church-space.component.html',
  styleUrl: './church-space.component.scss'
})
export class ChurchSpaceComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly listRoute = '/home/register/churchSpaces';
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  private readonly crud = inject(CrudService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);

  space: ChurchSpace = {name: '', description: '', capacity: null, color: '#8b5cf6', active: true};
  error = '';
  loading = false;
  saving = false;
  loadFailed = false;

  ngOnInit(): void {
    if (!this.id) return;
    this.loading = true;
    this.crud.onGet('churchSpace', this.id)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false))
      .subscribe({
        next: (space: ChurchSpace) => this.space = {...space, capacity: space.capacity || null},
        error: (error: HttpErrorResponse) => {
          this.loadFailed = true;
          this.error = agendaError(error);
        }
      });
  }

  save(): void {
    if (this.loading || this.saving || this.loadFailed) return;

    const name = this.space.name?.trim();
    const capacity = this.space.capacity ?? 0;
    const color = '#' + this.space.color.replace(/^#/, '');
    if (!name || !Number.isInteger(capacity) || capacity < 0 || !/^#[a-f0-9]{6}$/i.test(color)) {
      this.error = 'agenda_space_invalid';
      return;
    }

    this.error = '';
    this.saving = true;
    const payload = {...this.space, name, capacity, color};
    const request = this.id ? this.crud.onUpdate('churchSpace', this.id, payload)
      : this.crud.onSave('churchSpace', payload);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate('common_message_success')});
        void this.router.navigateByUrl(this.listRoute);
      },
      error: (error: HttpErrorResponse) => this.error = agendaError(error)
    });
  }
}
