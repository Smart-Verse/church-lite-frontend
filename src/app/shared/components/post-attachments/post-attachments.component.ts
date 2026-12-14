import { Component, computed, inject, input, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TranslateService } from '../../services/translate/translate.service';
import { ImageUploadComponent } from '../inputs/image-upload/image-upload.component';

@Component({
  selector: 'app-post-attachments',
  imports: [ButtonModule, ImageUploadComponent],
  templateUrl: './post-attachments.component.html',
  styleUrl: './post-attachments.component.scss'
})
export class PostAttachmentsComponent {
  readonly ownerId = input.required<string>();
  readonly disabled = input(false);
  readonly t = inject(TranslateService);
  readonly limit = 10;
  private nextId = 0;
  protected readonly attachments = signal([this.emptyAttachment()]);
  readonly keys = computed(() => this.attachments().map(item => item.key).filter(Boolean));
  readonly pending = computed(() => this.attachments().some(item => item.pending));

  reset(): void {
    this.attachments.set([this.emptyAttachment()]);
  }

  protected togglePending(id: number): void {
    this.attachments.update(items => items.map(item => item.id === id ? {...item, pending: !item.pending} : item));
  }

  protected setKey(id: number, key: string): void {
    this.attachments.update(items => {
      const next = key
        ? items.map(item => item.id === id ? {...item, key} : item)
        : items.filter(item => item.id !== id);
      if (next.length < this.limit && next.every(item => item.key)) next.push(this.emptyAttachment());
      return next;
    });
  }

  private emptyAttachment(): {id: number; key: string; pending: boolean} {
    return {id: this.nextId++, key: '', pending: false};
  }
}
