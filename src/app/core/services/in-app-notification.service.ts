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
 * ⚠️ سبب التسمية `InAppNotificationService` مش `NotificationService`:
 *    فيه class اسمه `NotificationService` في
 *    `core/services/notification.service.ts` وهو مسؤول عن
 *    الـToastr error toasts (مستخدم في `global-error.interceptor`
 *    و`global-error.handler`). لو سمّينا واحد منهم بالتاني
 *    هيحصل import collision.
 *
 * ملاحظات:
 *  - الـ`Authorization: Bearer` بيتحط تلقائياً من `auth.interceptor`.
 *  - مافيش `userId` في أي request — الباك بيفلتر بـ`req.user._id`.
 *  - الخدمات في المشروع بترجّع Observables بس (مافيش subscribe
 *    جوّه الـservice) — نفس الـconvention.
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
   * الباك بيتأكد إن الإشعار تابع للمستخدم الحالي.
   */
  markAsSeen(id: string): Observable<NotificationSeenResponse> {
    return this.http.patch<NotificationSeenResponse>(
      `${this.apiUrl}/${id}/seen`,
      {}
    );
  }

  /**
   * ✅ PATCH /api/notifications/mark-all-seen
   * بيحوّل كل إشعارات المستخدم الحالي بس (مافيش تأثير على غيره).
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
   * بنستخدمها في الـdropdown والصفحة.
   */
  static sortNewestFirst(list: Notification[]): Notification[] {
    return [...list].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }

  /**
   * ✅ عداد غير المقروءة محسوب محلياً — عشان نحدّث الـbadge
   * فوراً بعد markAsSeen من غير request زيادة.
   */
  static countUnread(list: Notification[]): number {
    return list.filter((n) => n.seen === false).length;
  }
}
