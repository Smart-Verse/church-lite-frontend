import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type NotificationType =
  | 'APPOINTMENT_24_HOURS'
  | 'APPOINTMENT_1_HOUR'
  | 'CASH_PENDING_APPROVAL'
  | 'CASH_APPROVED'
  | 'CASH_REJECTED'
  | 'MEMBER_PROFILE_IMAGE_UPDATED'
  | 'APPOINTMENT_PENDING_APPROVAL'
  | 'APPOINTMENT_APPROVED'
  | 'APPOINTMENT_REJECTED'
  | 'SCHEDULE_ASSIGNED'
  | 'SCHEDULE_CONFIRMED'
  | 'SCHEDULE_DECLINED'
  | 'SCHEDULE_SWAP_REQUESTED'
  | 'SCHEDULE_SWAP_ACCEPTED'
  | 'SCHEDULE_SWAP_APPROVED'
  | 'SCHEDULE_SWAP_REJECTED';

export interface UserNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  readAt?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  actionUrl?: string | null;
}

export interface NotificationListResponse {
  notifications: UserNotification[];
  unreadCount: number;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  constructor(private readonly http: HttpClient) {}

  list(unreadOnly = false): Observable<NotificationListResponse> {
    return this.http.get<NotificationListResponse>('getNotifications', {
      params: new HttpParams().set('unreadOnly', unreadOnly),
    });
  }

  markRead(notificationId: string): Observable<{ notification: UserNotification }> {
    return this.http.post<{ notification: UserNotification }>('markNotificationRead', { notificationId });
  }

  markAllRead(): Observable<{ unreadCount: number }> {
    return this.http.post<{ unreadCount: number }>('markAllNotificationsRead', { all: true });
  }
}
