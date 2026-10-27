import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Notification,
  NotificationsResponse,
  UnreadCountResponse,
  NotificationSeenResponse,
  MarkAllSeenResponse,
} from '../models/notification';

/**
 * ✅ In-App Notifications API.
 *
 * ⚠️ سبب التسمية `InAppNotificationService` وليس `NotificationService`:
 *    يوجد class باسم `NotificationService` في
 *    `core/services/notification.service.ts` وهو مسؤول عن
 *    الـToastr error toasts (مستخدم في `global-error.interceptor`
 *    و`global-error.handler`). فإذا سمّينا أحدهما باسم الآخر
 *    سيحدث import collision.
 *
 * ملاحظات:
 *  - يُوضع الـ`Authorization: Bearer` تلقائيًا من `auth.interceptor`.
 *  - لا يوجد `userId` في أي request — يفلتر الباك بـ`req.user._id`.
 *  - الخدمات في المشروع تعيد Observables فقط (لا يوجد subscribe
 *    داخل الـservice) — نفس الـconvention.
 */
@Injectable({ providedIn: 'root' })
export class InAppNotificationService {
  private readonly apiUrl = `${environment.apiUrl}/notifications`;

  constructor(private http: HttpClient) {}

  /* ------------------------------- Read ------------------------------- */

  /**
   * ✅ GET /api/notifications
   * إشعارات المستخدم الحالي فقط، الأحدث أولاً.
   */
  getNotifications(params?: {
    page?: number;
    limit?: number;
  }): Observable<NotificationsResponse> {
    let httpParams = new HttpParams();

    if (params?.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit) {
      httpParams = httpParams.set('limit', String(params.limit));
    }

    return this.http.get<NotificationsResponse>(this.apiUrl, {
      params: httpParams,
    });
  }

  /**
   * ✅ GET /api/notifications/unread-count
   * `{ success: true, count: 3 }` — عدد `seen: false`
   */
  getUnreadCount(): Observable<UnreadCountResponse> {
    return this.http.get<UnreadCountResponse>(`${this.apiUrl}/unread-count`);
  }

  /* ---------------------------- Mark as seen --------------------------- */

  /**
   * ✅ PATCH /api/notifications/:id/seen
   * يتحقق الباك من أن الإشعار تابع للمستخدم الحالي.
   */
  markAsSeen(id: string): Observable<NotificationSeenResponse> {
    return this.http.patch<NotificationSeenResponse>(
      `${this.apiUrl}/${id}/seen`,
      {}
    );
  }

  /**
   * ✅ PATCH /api/notifications/mark-all-seen
   * يحوّل كل إشعارات المستخدم الحالي فقط (لا تأثر على أي مستخدم آخر).
   */
  markAllAsSeen(): Observable<MarkAllSeenResponse> {
    return this.http.patch<MarkAllSeenResponse>(
      `${this.apiUrl}/mark-all-seen`,
      {}
    );
  }

  /* ------------------------------ Helpers ----------------------------- */

  /**
   * ✅ ترتيب: الأحدث أولاً + غير المقروءة فوق.
   * نستخدمها في الـdropdown والصفحة.
   */
  static sortNewestFirst(list: Notification[]): Notification[] {
    return [...list].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }

  /**
   * ✅ عداد غير المقروءة محسوب محليًا — لكي نحدّث الـbadge
   * فورًا بعد markAsSeen من غير request إضافي.
   */
  static countUnread(list: Notification[]): number {
    return list.filter((n) => n.seen === false).length;
  }
}
