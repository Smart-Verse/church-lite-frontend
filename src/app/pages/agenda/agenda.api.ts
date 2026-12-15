import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export type Approval = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';
export interface AgendaOption { id: string; name: string; color?: string; }
export interface AgendaEvent {
  id: string;
  title: string;
  description?: string;
  eventTypeName: string;
  eventTypeColor?: string;
  ministryName?: string;
  spaceId?: string;
  spaceName?: string;
  reserveAllSpaces: boolean;
  initialDate: string;
  finalDate: string;
}
export interface AgendaDraft {
  ministryId: string | null;
  eventTypeId: string | null;
  spaceId: string | null;
  reserveAllSpaces: boolean;
  publicEvent: boolean;
  description: string;
  initialDate: string;
  finalDate: string;
  recurrenceDays: string | null;
  recurrenceEndDate: string | null;
}
export interface AgendaRequest {
  id: string;
  recurrenceGroupId?: string;
  event: AgendaEvent;
  occurrences: AgendaEvent[];
  requester?: string;
  approvalStatus: Approval;
  rejectionReason?: string;
  conflict: boolean;
}
export interface AgendaConflict {
  event?: AgendaEvent;
  requestedStart: string;
  pending: boolean;
}
export interface AgendaBoard { events: AgendaEvent[]; spaces: AgendaOption[]; }
export interface MemberAgendaBoard extends AgendaBoard {
  eventTypes: AgendaOption[];
  ledMinistries: AgendaOption[];
  isMinistryLeader: boolean;
  isAgendaApprover: boolean;
  isPastor: boolean;
  pendingCount: number;
  publicToken?: string;
}
export interface AgendaApprover { id: string; name: string; pastor: boolean; }
export interface PublicAgendaLink { token: string; enabled: boolean; }

@Injectable({providedIn: 'root'})
export class AgendaApi {
  private readonly http = inject(HttpClient);

  board(month: Date, spaceId?: string | null) {
    return this.http.get<MemberAgendaBoard>('getMemberAgenda', {params: this.range(month, spaceId)});
  }

  publicBoard(token: string, month: Date, spaceId?: string | null) {
    return this.http.get<AgendaBoard & {churchName: string}>('getPublicAgenda',
      {params: this.range(month, spaceId).set('token', token)});
  }

  mine() {
    return this.http.get<{requests: AgendaRequest[]}>('getMyAppointmentRequests');
  }

  pending() {
    return this.http.get<{requests: AgendaRequest[]}>('getPendingAppointmentRequests');
  }

  check(draft: AgendaDraft) {
    return this.http.post<{conflicts: AgendaConflict[]; occurrences: number}>('checkAppointmentConflicts', {draft});
  }

  request(draft: AgendaDraft) {
    return this.http.post<{request: AgendaRequest}>('requestAppointment', {draft});
  }

  review(request: AgendaRequest, decision: Approval, rejectionReason: string | null) {
    return this.http.post<{request: AgendaRequest}>('reviewAppointmentRequest',
      {appointmentId: request.id, recurrenceGroupId: request.recurrenceGroupId, decision, rejectionReason});
  }

  cancel(appointmentId: string) {
    return this.http.post<{cancelled: boolean}>('cancelAppointmentRequest', {appointmentId});
  }

  eligibleApprovers(search: string) {
    return this.http.get<{members: AgendaOption[]}>('getEligibleMinistryLeaders', {params: {search}});
  }

  approvers() {
    return this.http.get<{approvers: AgendaApprover[]; isPastor: boolean}>('getAgendaApprovers');
  }

  appoint(memberId: string) {
    return this.http.post<{approver: AgendaApprover}>('addAgendaApprover', {memberId});
  }

  revoke(approverId: string) {
    return this.http.post('removeAgendaApprover', {approverId});
  }

  link() { return this.http.get<PublicAgendaLink>('getPublicAgendaLink'); }
  rotate() { return this.http.post<PublicAgendaLink>('rotatePublicAgendaLink', {confirm: true}); }
  setPublic(enabled: boolean) { return this.http.post<PublicAgendaLink>('setPublicAgendaEnabled', {enabled}); }

  private range(month: Date, spaceId?: string | null): HttpParams {
    const {startDate, endDate} = monthRange(month);
    const params = new HttpParams().set('startDate', startDate).set('endDate', endDate);
    return spaceId ? params.set('spaceId', spaceId) : params;
  }
}

export function monthRange(month: Date) {
  return {
    startDate: localDate(new Date(month.getFullYear(), month.getMonth(), 1)),
    endDate: localDate(new Date(month.getFullYear(), month.getMonth() + 1, 0))
  };
}

export function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${localDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

export function agendaError(error: {error?: {message?: string} | string}): string {
  const key = typeof error.error === 'string' ? error.error : error.error?.message;
  return key && /^(agenda|schedule|team|ministry)_[a-z_]+$/.test(key) ? key : 'agenda_load_error';
}
