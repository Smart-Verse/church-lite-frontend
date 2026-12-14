import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslateService} from '../../shared/services/translate/translate.service';
import {SocialStockApi} from '../social-stock/social-stock.api';
import {FormsModule} from '@angular/forms';
import {finalize, forkJoin} from 'rxjs';
import {SharedCommonModule} from '../../shared/common/shared-common.module';
import {ImageUploadService} from '../../shared/components/inputs/image-upload/image-upload.service';
import {ToastService} from '../../shared/services/toast/toast.service';
import {MemberProfileService} from '../member-profile/member-profile.service';
import {FeedComment, FeedPost} from './member-feed.models';
import {MemberFeedService} from './member-feed.service';

@Component({
  selector: 'app-member-feed',
  imports: [SharedCommonModule, FormsModule, RouterLink],
  providers: [ImageUploadService, ToastService],
  templateUrl: './member-feed.component.html',
  styleUrl: './member-feed.component.scss'
})
export class MemberFeedComponent implements OnInit {
  posts: FeedPost[] = [];
  content = '';
  imageKeys: string[] = [''];
  comments: Record<string, string> = {};
  replies: Record<string, string> = {};
  replyingTo: string | null = null;
  loading = true;
  saving = false;
  ownerId = '';
  showSocialNeeds = false;
  readonly stockText = inject(TranslateService);
  private readonly stock = inject(SocialStockApi);
  private readonly destroy = inject(DestroyRef);

  constructor(private api: MemberFeedService, private profile: MemberProfileService, private storage: ImageUploadService, private toast: ToastService) {
  }

  ngOnInit() {
    this.stock.needs().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: data => this.showSocialNeeds = data.enabled && data.items.length > 0,
      error: () => this.showSocialNeeds = false
    });
    this.profile.get().subscribe({
      next: p => {
        this.ownerId = p.ownerId;
        this.load()
      }, error: () => {
        this.loading = false;
        this.toast.error({summary: 'Feed', detail: 'Não foi possível identificar seu perfil.'})
      }
    })
  }

  imageCount() {
    return this.imageKeys.filter(Boolean).length
  }

  load() {
    this.loading = true;
    this.api.list().pipe(finalize(() => this.loading = false)).subscribe({
      next: p => {
        this.posts = p;
        this.hydrate()
      }, error: () => this.toast.error({summary: 'Feed', detail: 'Não foi possível carregar o feed.'})
    })
  }

  imageChanged(i: number, key: string) {
    this.imageKeys[i] = key;
    if (key && this.imageKeys.length < 10 && !this.imageKeys.includes('')) this.imageKeys.push('')
  }

  publish() {
    const images = this.imageKeys.filter(Boolean);
    if (!this.content.trim() && !images.length) return;
    this.saving = true;
    this.api.create(this.content, images).pipe(finalize(() => this.saving = false)).subscribe({
      next: p => {
        this.content = '';
        this.imageKeys = [''];
        this.posts.unshift(p);
        this.hydrate()
      }, error: () => this.toast.error({summary: 'Feed', detail: 'Não foi possível publicar.'})
    })
  }

  like(p: FeedPost) {
    this.api.like(p.id).subscribe(x => Object.assign(p, x))
  }

  comment(p: FeedPost) {
    const value = (this.comments[p.id] || '').trim();
    if (!value) return;
    this.api.comment(p.id, value).subscribe(x => {
      Object.assign(p, x);
      this.comments[p.id] = '';
      this.hydrate()
    })
  }

  commentLike(p: FeedPost, c: FeedComment) {
    this.api.commentLike(p.id, c.id).subscribe(x => {
      Object.assign(p, x);
      this.hydrate()
    })
  }

  startReply(c: FeedComment) {
    this.replyingTo = this.replyingTo === c.id ? null : c.id
  }

  reply(p: FeedPost, c: FeedComment) {
    const value = (this.replies[c.id] || '').trim();
    if (!value) return;
    this.api.reply(p.id, c.id, value).subscribe(x => {
      Object.assign(p, x);
      this.replies[c.id] = '';
      this.replyingTo = null;
      this.hydrate()
    })
  }

  visibility(p: FeedPost) {
    this.api.visibility(p.id).subscribe(x => Object.assign(p, x))
  }

  remove(p: FeedPost) {
    if (!confirm('Excluir esta publicação?')) return;
    this.api.delete(p.id).subscribe(() => this.posts = this.posts.filter(x => x.id !== p.id))
  }

  removeComment(p: FeedPost, id: string) {
    this.api.deleteComment(p.id, id).subscribe(() => p.comments = p.comments.filter(x => x.id !== id))
  }

  private hydrate() {
    for (const p of this.posts) {
      const calls = p.images.map(k => this.storage.onRequestDonwload(k));
      if (calls.length) forkJoin(calls).subscribe(r => p.imageUrls = r.map(x => x.url));
      this.avatar(p.author);
      for (const c of p.comments) this.hydrateComment(c)
    }
  }

  private hydrateComment(c: FeedComment) {
    this.avatar(c.author);
    for (const reply of c.replies || []) this.hydrateComment(reply)
  }

  private avatar(author: { image: string | null; avatarUrl?: string | null }) {
    if (author.image) this.storage.onRequestDonwload(author.image).subscribe(x => author.avatarUrl = x.url)
  }
}
