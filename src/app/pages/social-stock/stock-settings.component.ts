import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize, map } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { RequestData } from '../../shared/interfaces/request-data';
import { CrudService } from '../../shared/services/crud/crud.service';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { SocialStockApi, StockAuthor, stockError, StockSettings } from './social-stock.api';

@Component({
  selector: 'app-stock-settings',
  imports: [SharedCommonModule, BreadcrumbModule, ToggleSwitchModule],
  templateUrl: './stock-settings.component.html',
  styleUrl: './social-stock.page.scss'
})
export class StockSettingsComponent implements OnInit {
  readonly t = inject(TranslateService);
  private readonly api = inject(SocialStockApi);
  private readonly crud = inject(CrudService);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);

  settings?: StockSettings;
  author: StockAuthor | null = null;
  readonly search = (query: string) => this.api.authors(query);
  readonly tokens = ['{{itens}}', '{{igreja}}'];
  loading = true;
  saving = false;
  error = '';

  ngOnInit(): void {
    this.crud.onGetAll('socialStockSettings', new RequestData())
      .pipe(map(result => result.contents[0] as StockSettings | undefined), takeUntilDestroyed(this.destroy),
        finalize(() => this.loading = false))
      .subscribe({
        next: data => {
          this.settings = data;
          if (data?.autoPublishAuthorAccessId) {
            const id = data.autoPublishAuthorAccessId;
            this.author = {id, name: this.t.translate('stock_configured_author')};
            this.search('').pipe(takeUntilDestroyed(this.destroy)).subscribe({
              next: authors => {
                if (this.author?.id === id) this.author = authors.find(author => author.id === id) ?? this.author;
              }
            });
          }
        },
        error: error => this.error = stockError(error)
      });
  }

  addToken(token: string): void {
    if (this.settings) this.settings.autoPublishTemplate = `${this.settings.autoPublishTemplate || ''} ${token}`;
  }

  get preview(): string {
    return (this.settings?.autoPublishTemplate ?? '')
      .replaceAll('{{igreja}}', this.t.translate('stock_preview_church'))
      .replaceAll('{{itens}}', this.t.translate('stock_preview_items'));
  }

  save(): void {
    if (!this.settings || this.saving) return;
    this.error = '';
    this.saving = true;
    this.crud.onUpdate('socialStockSettings', this.settings.id, {
      ...this.settings, autoPublishAuthorAccessId: this.author?.id ?? null
    }).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
      next: () => this.toast.success({summary: this.t.translate('common_message'), detail: this.t.translate('common_message_success')}),
      error: error => this.error = stockError(error)
    });
  }
}
