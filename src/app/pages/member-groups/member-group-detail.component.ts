import {Component, DestroyRef, inject, OnInit, viewChild} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {FormsModule} from '@angular/forms';
import {catchError, finalize, forkJoin, of, switchMap} from 'rxjs';
import {SharedCommonModule} from '../../shared/common/shared-common.module';
import {ImageUploadService} from '../../shared/components/inputs/image-upload/image-upload.service';
import {PostAttachmentsComponent} from '../../shared/components/post-attachments/post-attachments.component';
import {PostGalleryComponent} from '../../shared/components/post-gallery/post-gallery.component';
import {ToastService} from '../../shared/services/toast/toast.service';
import {TranslateService} from '../../shared/services/translate/translate.service';
import {MemberFeedService} from '../member-feed/member-feed.service';
import {FeedPost} from '../member-feed/member-feed.models';
import {MemberProfileService} from '../member-profile/member-profile.service';
import {CommunityGroup, CommunityGroupMember} from './member-groups.models';
import {MemberGroupsService} from './member-groups.service';

@Component({
  selector: 'app-member-group-detail',
  imports: [SharedCommonModule, FormsModule, RouterLink, PostAttachmentsComponent, PostGalleryComponent],
  providers: [ImageUploadService, ToastService],
  templateUrl: './member-group-detail.component.html',
  styleUrl: './member-group-detail.component.scss'
})
export class MemberGroupDetailComponent implements OnInit {
  readonly t = inject(TranslateService);
  readonly attachments = viewChild(PostAttachmentsComponent);
  readonly contentLimit = 3000;
  private readonly destroy = inject(DestroyRef);
  private readonly profile = inject(MemberProfileService);
  group?: CommunityGroup;
  members: CommunityGroupMember[] = [];
  posts: FeedPost[] = [];
  content = '';
  editing = false;
  loading = true;
  saving = false;
  publishing = false;
  uploading = false;
  ownerId?: string;
  groupImageUrl: string | null = null;
  error = '';

  constructor(private readonly route: ActivatedRoute, private readonly groups: MemberGroupsService,
              private readonly feed: MemberFeedService, private readonly images: ImageUploadService,
              private readonly toast: ToastService) {}

  ngOnInit(): void { this.load(); }

  get isMember(): boolean {
    return this.group?.membership?.status === 'ACTIVE';
  }

  get canEdit(): boolean {
    const role = this.group?.membership?.role;
    return this.isMember && (role === 'ADMIN' || role === 'MODERATOR');
  }

  get canPublish(): boolean {
    return this.isMember && !!this.ownerId && !this.publishing && !this.attachments()?.pending()
      && !!(this.content.trim() || this.attachments()?.keys().length);
  }

  load(): void {
    this.loading = true;
    const id = this.route.snapshot.paramMap.get('id')!;
    this.groups.list().pipe(switchMap(groups => {
      this.group = groups.find(item => item.id === id);
      if (!this.group) throw new Error('group_not_found');
      return forkJoin({
        members: this.isMember ? this.groups.members(id).pipe(catchError(() => of([]))) : of([]),
        posts: this.isMember ? this.feed.list().pipe(catchError(() => of([]))) : of([]),
        profile: this.isMember ? this.profile.get().pipe(catchError(() => of(null))) : of(null),
        image: this.group.image
          ? this.images.onRequestDonwload(this.group.image).pipe(catchError(() => of(null)))
          : of(null)
      });
    }), takeUntilDestroyed(this.destroy), finalize(() => this.loading = false)).subscribe({
      next: result => {
        this.members = result.members;
        this.posts = result.posts.filter(post => post.groupId === this.group?.id);
        this.groupImageUrl = result.image?.url ?? null;
        this.ownerId = result.profile?.ownerId;
      },
      error: () => this.error = 'Não foi possível carregar este grupo.'
    });
  }

  imageChanged(value: string): void { if (this.group) this.group.image = value || null; }
  toggleUpload(): void { this.uploading = !this.uploading; }

  save(): void {
    if (!this.group || !this.canEdit || !this.group.name.trim()) return;
    this.saving = true;
    this.groups.update(this.group).pipe(finalize(() => this.saving = false)).subscribe({
      next: group => { this.group = group; this.editing = false; this.toast.success({summary: 'Grupo', detail: 'Grupo atualizado com sucesso.'}); },
      error: () => this.toast.error({summary: 'Grupo', detail: 'Não foi possível atualizar o grupo.'})
    });
  }

  publish(): void {
    if (!this.group || !this.canPublish) return;
    this.publishing = true;
    this.feed.create(this.content.trim(), this.attachments()?.keys() ?? [], this.group.id)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.publishing = false)).subscribe({
        next: post => {
          this.posts = [post, ...this.posts];
          this.content = '';
          this.attachments()?.reset();
        },
        error: () => this.toast.error({summary: this.t.translate('community_title'), detail: this.t.translate('community_publish_error')})
    });
  }
}
