import { Component, DestroyRef, inject, OnInit, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { catchError, finalize, map, Observable, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { ImageUploadService } from '../../shared/components/inputs/image-upload/image-upload.service';
import { PostAttachmentsComponent } from '../../shared/components/post-attachments/post-attachments.component';
import { PostGalleryComponent } from '../../shared/components/post-gallery/post-gallery.component';
import { ToastService } from '../../shared/services/toast/toast.service';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { SocialProfile } from '../member-profile/member-profile.models';
import { MemberProfileService } from '../member-profile/member-profile.service';
import { SocialStockApi, StockNeed } from '../social-stock/social-stock.api';
import { FeedAuthor, FeedComment, FeedPost } from './member-feed.models';
import { MemberFeedService } from './member-feed.service';

@Component({
  selector: 'app-member-feed',
  imports: [SharedCommonModule, RouterLink, ConfirmDialogModule, PostAttachmentsComponent, PostGalleryComponent],
  providers: [ImageUploadService, ToastService, ConfirmationService],
  templateUrl: './member-feed.component.html',
  styleUrl: './member-feed.component.scss'
})
export class MemberFeedComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly contentLimit = 3000;
  readonly commentLimit = 1000;
  readonly attachments = viewChild(PostAttachmentsComponent);
  readonly openComments = new Set<string>();
  readonly pendingPosts = new Set<string>();
  private readonly api = inject(MemberFeedService);
  private readonly profile = inject(MemberProfileService);
  private readonly storage = inject(ImageUploadService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly stock = inject(SocialStockApi);
  private readonly destroy = inject(DestroyRef);

  posts: FeedPost[] = [];
  member?: SocialProfile;
  memberAvatarUrl: string | null = null;
  needs: StockNeed[] = [];
  content = '';
  comments: Record<string, string> = {};
  replies: Record<string, string> = {};
  replyingTo: string | null = null;
  loading = true;
  saving = false;
  loadError = '';

  ngOnInit(): void {
    this.stock.needs().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: data => this.needs = data.enabled ? data.items : [],
      error: () => this.needs = []
    });
    this.load();
  }

  get imageCount(): number {
    return this.attachments()?.keys().length ?? 0;
  }

  get canPublish(): boolean {
    return !!this.member && !this.saving && !this.attachments()?.pending() && !!(this.content.trim() || this.imageCount);
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    if (this.member) {
      this.loadPosts();
      return;
    }
    this.profile.get().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: member => {
        this.member = member;
        if (member.profileImage) {
          this.signedImage(member.profileImage).pipe(takeUntilDestroyed(this.destroy)).subscribe(url => this.memberAvatarUrl = url);
        }
        this.loadPosts();
      },
      error: () => {
        this.loading = false;
        this.loadError = 'community_profile_error';
      }
    });
  }

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? '').join('').toLocaleUpperCase();
  }

  publish(): void {
    if (!this.canPublish) return;
    const images = this.attachments()?.keys() ?? [];
    this.saving = true;
    this.api.create(this.content.trim(), images)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)).subscribe({
        next: post => {
          this.content = '';
          this.attachments()?.reset();
          this.posts = [post, ...this.posts];
          this.hydratePost(post);
        },
        error: () => this.showError('community_publish_error')
      });
  }

  commentCount(comments: FeedComment[]): number {
    return comments.reduce((count, comment) => count + 1 + this.commentCount(comment.replies ?? []), 0);
  }

  toggleComments(post: FeedPost): void {
    if (this.openComments.has(post.id)) this.openComments.delete(post.id);
    else this.openComments.add(post.id);
  }

  like(post: FeedPost): void {
    this.updatePost(post, this.api.like(post.id));
  }

  comment(post: FeedPost): void {
    const value = (this.comments[post.id] ?? '').trim();
    if (!value) return;
    this.updatePost(post, this.api.comment(post.id, value), () => this.comments[post.id] = '');
  }

  commentLike(post: FeedPost, comment: FeedComment): void {
    this.updatePost(post, this.api.commentLike(post.id, comment.id));
  }

  startReply(comment: FeedComment): void {
    this.replyingTo = this.replyingTo === comment.id ? null : comment.id;
  }

  reply(post: FeedPost, parent: FeedComment): void {
    const value = (this.replies[parent.id] ?? '').trim();
    if (!value) return;
    this.updatePost(post, this.api.reply(post.id, parent.id, value), () => {
      this.replies[parent.id] = '';
      this.replyingTo = null;
    });
  }

  visibility(post: FeedPost): void {
    this.updatePost(post, this.api.visibility(post.id));
  }

  remove(post: FeedPost): void {
    this.confirmation.confirm({
      message: this.t.translate('community_delete_confirmation'),
      header: this.t.translate('community_delete_post'),
      acceptLabel: this.t.translate('datatable_delete'),
      rejectLabel: this.t.translate('common_action_cancel'),
      accept: () => this.runPostAction(post, this.api.delete(post.id), () => {
        this.posts = this.posts.filter(item => item.id !== post.id);
        this.openComments.delete(post.id);
      })
    });
  }

  removeComment(post: FeedPost, id: string): void {
    this.runPostAction(post, this.api.deleteComment(post.id, id), () => {
      post.comments = this.withoutComment(post.comments, id);
    });
  }

  private loadPosts(): void {
    this.api.list().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: posts => {
        this.posts = posts;
        posts.forEach(post => this.hydratePost(post));
      },
      error: () => this.loadError = 'community_feed_error'
    });
  }

  private updatePost(post: FeedPost, request: Observable<FeedPost>, afterUpdate?: () => void): void {
    this.runPostAction(post, request, updated => {
      Object.assign(post, updated);
      afterUpdate?.();
      this.hydratePost(post);
    });
  }

  private runPostAction<T>(post: FeedPost, request: Observable<T>, action: (result: T) => void): void {
    if (this.pendingPosts.has(post.id)) return;
    this.pendingPosts.add(post.id);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.pendingPosts.delete(post.id))).subscribe({
      next: action,
      error: () => this.showError('community_interaction_error')
    });
  }

  private withoutComment(comments: FeedComment[], id: string): FeedComment[] {
    return comments.filter(comment => comment.id !== id).map(comment => ({
      ...comment, replies: this.withoutComment(comment.replies ?? [], id)
    }));
  }

  private hydratePost(post: FeedPost): void {
    this.hydrateAuthor(post.author);
    this.hydrateComments(post.comments);
  }

  private hydrateComments(comments: FeedComment[]): void {
    for (const comment of comments) {
      this.hydrateAuthor(comment.author);
      this.hydrateComments(comment.replies ?? []);
    }
  }

  private hydrateAuthor(author: FeedAuthor): void {
    if (!author.image || author.avatarUrl) return;
    this.signedImage(author.image).pipe(takeUntilDestroyed(this.destroy)).subscribe(url => author.avatarUrl = url);
  }

  private signedImage(key: string): Observable<string | null> {
    return this.storage.onRequestDonwload(key).pipe(map(result => result.url), catchError(() => of(null)));
  }

  private showError(key: string): void {
    this.toast.error({summary: this.t.translate('community_title'), detail: this.t.translate(key)});
  }
}
