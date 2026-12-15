import { Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { finalize, map, Observable, of } from 'rxjs';
import { SharedCommonModule } from '../../shared/common/shared-common.module';
import { TranslateService } from '../../shared/services/translate/translate.service';
import { AgendaOption, agendaError } from '../agenda/agenda.api';
import { MinistryRole, MinistryTeam, MyMinistry, ScheduleApi, Skill, TeamMember } from './schedule.api';
import { ScheduleAvatarComponent } from './schedule-avatar.component';

@Component({
  selector: 'app-ministry-team',
  imports: [SharedCommonModule, RouterLink, BreadcrumbModule, ScheduleAvatarComponent],
  templateUrl: './ministry-team.component.html',
  styleUrl: './ministry-team.component.scss'
})
export class MinistryTeamComponent implements OnInit {
  readonly memberId = input<string | null>(null);
  readonly staff = input(false);
  readonly t = inject(TranslateService);
  readonly staffRoute = inject(ActivatedRoute).snapshot.data['staff'] === true;
  get staffEditor(): boolean { return this.staff() || this.staffRoute; }
  get isMinistryList(): boolean { return !this.memberId() && !this.staffRoute && !this.selected; }
  private readonly api = inject(ScheduleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly standalone = {standalone:true};
  ministries: AgendaOption[] = [];
  myMinistries: MyMinistry[] = [];
  get managesAnyMinistry(): boolean { return this.myMinistries.some(ministry => ministry.canManage); }
  linked: AgendaOption[] = [];
  selected: string | null = null;
  team?: MinistryTeam;
  skills: Skill[] = [];
  skillsByMember: Record<string, Skill[]> = {};
  readonly roles = (['MEMBER','LEADER'] as const).map(value => ({
    value, label:this.t.translate('team_role_' + value.toLowerCase())
  }));
  person: AgendaOption | null = null;
  role: MinistryRole = 'MEMBER';
  stage: 'team' | 'skills' = 'team';
  skillId: string | null = null;
  skillName = '';
  skillDescription = '';
  busy = false;
  error = '';

  readonly search = (query: string) => this.selected
    ? this.api.people(this.selected, query).pipe(map(result => result.members
      .filter(member => !this.team?.members.some(item => item.id === member.id))))
    : of([]);

  ngOnInit(): void {
    this.selected = this.route.snapshot.paramMap.get('id');
    if (this.isMinistryList) {
      this.run(this.api.myMinistries(), ({ministries}) => this.myMinistries = ministries);
    } else if (this.selected && !this.memberId()) this.load();
    else {
      this.run(this.api.ministries(), ({ministries}) => this.ministries = ministries);
      this.loadLinks();
    }
  }

  get people(): TeamMember[] {
    return this.team?.members.filter(member => !this.memberId() || this.memberId() === member.id) ?? [];
  }

  load(): void {
    this.team = undefined;
    this.person = null;
    if (this.selected) this.run(this.api.team(this.selected), team => {
      this.skills = team.skills.filter(skill => skill.active);
      this.skillsByMember = Object.fromEntries(team.members.map(member =>
        [member.id,this.skills.filter(skill => member.skillIds.includes(skill.id))]));
      this.team = team;
    });
  }

  add(): void {
    const memberId = this.memberId() ?? this.person?.id;
    if (!this.selected || !memberId) return;
    this.run(this.api.saveMember(this.selected, memberId, this.staffEditor ? this.role : null),
      () => { this.load(); this.loadLinks(); });
  }

  update(member: TeamMember, role: MinistryRole | null, skills: Skill[]): void {
    if (!this.selected) return;
    this.run(this.api.saveMember(this.selected, member.id, role, skills.map(skill => skill.id)), () => this.load());
  }

  remove(member: TeamMember): void {
    if (this.selected) this.run(this.api.removeMember(this.selected, member.id), () => { this.load(); this.loadLinks(); });
  }

  edit(skill: Skill): void {
    this.skillId = skill.id;
    this.skillName = skill.name;
    this.skillDescription = skill.description ?? '';
  }

  saveSkill(): void {
    if (!this.selected || !this.skillName.trim()) return;
    this.run(this.api.saveSkill(this.selected, this.skillId, this.skillName, this.skillDescription), () => {
      this.skillId = null;
      this.skillName = this.skillDescription = '';
      this.load();
    });
  }

  disableSkill(id: string): void {
    if (this.selected) this.run(this.api.removeSkill(this.selected, id), () => this.load());
  }

  private loadLinks(): void {
    const memberId = this.memberId();
    if (memberId) this.api.memberMinistries(memberId).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => this.linked = result.ministries, error: error => this.error = agendaError(error)
    });
  }

  private run<T>(request: Observable<T>, after: (value: T) => void): void {
    this.busy = true;
    this.error = '';
    request.pipe(finalize(() => this.busy = false), takeUntilDestroyed(this.destroy)).subscribe({
      next: after, error: error => this.error = agendaError(error)
    });
  }
}
