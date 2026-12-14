import {Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {CommunityGroup, CommunityGroupMember, CommunityGroupMembership} from './member-groups.models';

@Injectable({providedIn: 'root'})
export class MemberGroupsService {
  private readonly url = environment.socialApiUrl;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<CommunityGroup[]> {
    return this.http.get<{groups: CommunityGroup[]; memberships: CommunityGroupMembership[]}>(`${this.url}/listSocialGroups`)
      .pipe(map(response => {
        const memberships = new Map((response.memberships ?? []).map(member => [member.groupId, member]));
        return (response.groups ?? []).map(group => ({...group, membership: memberships.get(group.id)}));
      }));
  }

  create(name: string, description: string, visibility: 'PUBLIC' | 'PRIVATE'): Observable<CommunityGroup> {
    return this.http.post<{group: CommunityGroup}>(`${this.url}/createSocialGroup`, {name, description, image: null, visibility})
      .pipe(map(({group}) => ({...group, membership: {groupId: group.id, status: 'ACTIVE', role: 'ADMIN'}})));
  }

  join(groupId: string): Observable<CommunityGroupMembership> {
    return this.http.post<{member: CommunityGroupMembership}>(`${this.url}/joinSocialGroup`, {groupId})
      .pipe(map(response => response.member));
  }

  update(group: CommunityGroup): Observable<CommunityGroup> {
    return this.http.post<{group: CommunityGroup}>(`${this.url}/updateSocialGroup`, {
      groupId: group.id, name: group.name, description: group.description, image: group.image,
      visibility: group.visibility, active: group.active
    }).pipe(map(response => ({...response.group, membership: group.membership})));
  }

  members(groupId: string): Observable<CommunityGroupMember[]> {
    return this.http.get<{members: CommunityGroupMember[]}>(`${this.url}/listSocialGroupMembers`, {params: {groupId}})
      .pipe(map(response => response.members || []));
  }
}
