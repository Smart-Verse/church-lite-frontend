import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { AgendaEvent, AgendaOption, monthRange } from '../agenda/agenda.api';

export type ScheduleStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED';
export type ResponseStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'SWAP_REQUESTED';
export interface MyMinistry extends AgendaOption { canManage: boolean; }
export type MinistryRole = 'MEMBER' | 'LEADER';
export interface Skill { id: string; name: string; description?: string; active: boolean; }
export interface TeamMember { id: string; membershipId: string; name: string; image?: string; role: MinistryRole; skillIds: string[]; }
export interface MinistryTeam { ministry: AgendaOption; members: TeamMember[]; skills: Skill[]; }
export interface Assignment {
  id: string; memberId: string; memberName: string; image?: string; skillId?: string; skillName?: string;
  status: ResponseStatus; replaced: boolean; assignedAt: string; declineReason?: string;
}
export interface Schedule {
  id: string; event: AgendaEvent; ministry: AgendaOption; status: ScheduleStatus;
  arrivalTime?: string; notes?: string; assignments: Assignment[];
}
export interface Conflict {
  conflictMinistryName: string; conflictSkillName?: string; conflictEventName?: string;
  conflictStart: string; conflictEnd: string; conflictAssignedAt: string;
}
export interface Candidate {
  id: string; name: string; image?: string; skillIds: string[]; availability: 'AVAILABLE' | 'CONFLICT_ASSIGNED' | 'UNAVAILABLE';
  conflict?: Conflict; reason?: string; lastServed?: string;
}
export interface Unavailability { id: string; startDate: string; endDate: string; reason?: string; }
export interface Swap {
  id: string; assignmentId: string; event: AgendaEvent; ministry: AgendaOption; skillName?: string;
  requester: string; target?: string; status: 'PENDING_PEER' | 'PENDING_LEADER' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason?: string; leaderNote?: string; canRespond: boolean; canReview: boolean; mine: boolean;
}

@Injectable({providedIn:'root'})
export class ScheduleApi {
  private readonly http = inject(HttpClient);

  ministries() { return this.http.get<{ministries: AgendaOption[]}>('getMyLedMinistries'); }
  myMinistries() { return this.http.get<{ministries: MyMinistry[]}>('getMyMinistries'); }
  memberMinistries(memberId: string) {
    return this.http.get<{ministries: AgendaOption[]}>('getMemberMinistries', {params:{memberId}});
  }
  team(ministryId: string) {
    return this.http.get<MinistryTeam>('getMinistryTeam', {params:{ministryId}});
  }
  people(ministryId: string, search: string) {
    return this.http.get<{members: AgendaOption[]}>('searchMinistryTeamCandidates', {params:{ministryId,search}});
  }
  saveMember(ministryId: string, memberId: string, role: MinistryRole | null, skillIds?: string[]) {
    return this.http.post<{member: TeamMember}>('upsertMinistryMember', {ministryId,memberId,role,skillIds});
  }
  removeMember(ministryId: string, memberId: string) {
    return this.http.post('removeMinistryMember', {ministryId,memberId});
  }
  saveSkill(ministryId: string, skillId: string | null, name: string, description: string) {
    return this.http.post<{skill: Skill}>('saveMinistrySkill', {ministryId,skillId,name,description});
  }
  removeSkill(ministryId: string, skillId: string) {
    return this.http.post('removeMinistrySkill', {ministryId,skillId});
  }

  board(ministryId: string, startDate: string, endDate: string) {
    return this.http.get<{events: AgendaEvent[]; schedules: Schedule[]}>('getMinistrySchedules',
      {params:{ministryId,startDate,endDate}});
  }
  save(appointmentId: string, ministryId: string, arrivalTime: string, notes: string) {
    return this.http.post<{schedule: Schedule}>('saveServiceSchedule', {appointmentId,ministryId,arrivalTime,notes});
  }
  publish(scheduleId: string) { return this.http.post<{schedule: Schedule}>('publishServiceSchedule', {scheduleId}); }
  cancel(scheduleId: string) { return this.http.post<{schedule: Schedule}>('cancelServiceSchedule', {scheduleId}); }
  eligible(appointmentId: string, ministryId: string, skillId?: string | null) {
    let params = new HttpParams().set('appointmentId',appointmentId).set('ministryId',ministryId);
    if (skillId) params = params.set('skillId',skillId);
    return this.http.get<{candidates: Candidate[]}>('getEligibleScheduleMembers', {params});
  }
  assign(scheduleId: string, memberId: string, skillId: string | null, replacesAssignmentId: string | null) {
    return this.http.post<{assignment: Assignment}>('assignScheduleMember', {scheduleId,memberId,skillId,replacesAssignmentId});
  }
  remove(assignmentId: string) { return this.http.post('removeScheduleAssignment', {assignmentId}); }
  overview(month: Date) {
    return this.http.get<{schedules: Schedule[]}>('getCrossMinistrySchedules', {params:monthRange(month)});
  }

  mine() { return this.http.get<{schedules: Schedule[]; swaps: Swap[]}>('getMySchedules'); }
  respond(assignmentId: string, status: 'CONFIRMED' | 'DECLINED', reason?: string) {
    return this.http.post('respondScheduleAssignment', {assignmentId,status,reason});
  }
  unavailabilities() { return this.http.get<{unavailabilities: Unavailability[]}>('getMyUnavailabilities'); }
  saveUnavailable(unavailabilityId: string | null, startDate: string, endDate: string, reason: string) {
    return this.http.post('saveMemberUnavailability', {unavailabilityId,startDate,endDate,reason});
  }
  deleteUnavailable(unavailabilityId: string) {
    return this.http.post('deleteMemberUnavailability', {unavailabilityId});
  }
  swapCandidates(assignmentId: string) {
    return this.http.get<{candidates: Candidate[]}>('getSwapCandidates', {params:{assignmentId}});
  }
  swap(assignmentId: string, targetMemberId: string | null, reason: string) {
    return this.http.post('requestScheduleSwap', {assignmentId,targetMemberId,reason});
  }
  peer(swapId: string, accept: boolean) { return this.http.post('respondScheduleSwapPeer', {swapId,accept}); }
  review(swapId: string, approve: boolean, targetMemberId: string | null, note: string) {
    return this.http.post('reviewScheduleSwapLeader', {swapId,approve,targetMemberId,note});
  }
}
