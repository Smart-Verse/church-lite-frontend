import { Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, forkJoin, map, of, switchMap } from 'rxjs';
import { TranslateService } from '../../services/translate/translate.service';
import { ImageUploadService } from '../inputs/image-upload/image-upload.service';

@Component({
  selector: 'app-post-gallery',
  templateUrl: './post-gallery.component.html',
  styleUrl: './post-gallery.component.scss'
})
export class PostGalleryComponent {
  readonly images = input.required<string[]>();
  protected readonly t = inject(TranslateService);
  private readonly storage = inject(ImageUploadService);
  protected readonly urls = toSignal(toObservable(this.images).pipe(
    distinctUntilChanged((before, after) => before.length === after.length && before.every((key, index) => key === after[index])),
    switchMap(keys => keys.length ? forkJoin(keys.map(key => this.storage.onRequestDonwload(key).pipe(
      map((result: {url: string}) => result.url),
      catchError(() => of(null))
    ))) : of([])),
    map(urls => urls.filter((url): url is string => !!url))
  ), {initialValue: []});
}
