import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';
import { ImageUploadService } from '../../shared/components/inputs/image-upload/image-upload.service';

@Component({
  selector: 'app-schedule-avatar',
  template: `<span aria-hidden="true">@if (url()) { <img [src]="url()" alt="" loading="lazy" /> } @else { {{ initials() }} }</span>`,
  styles: `
    span { display:grid; place-items:center; background:var(--p-content-hover-background); color:var(--p-primary-color);
      inline-size:2rem; block-size:2rem; border-radius:50%; overflow:hidden; font-size:.72rem; font-weight:600; }
    img { width:100%; height:100%; object-fit:cover; }
  `
})
export class ScheduleAvatarComponent {
  readonly name = input.required<string>();
  readonly image = input<string>();
  private readonly storage = inject(ImageUploadService);
  protected readonly initials = computed(() => this.name().trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toLocaleUpperCase());
  protected readonly url = toSignal(toObservable(this.image).pipe(switchMap(key => key
    ? this.storage.onRequestDonwload(key).pipe(map(result => result.url as string), catchError(() => of(null)))
    : of(null))), {initialValue:null});
}
