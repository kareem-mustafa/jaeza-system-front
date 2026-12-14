import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';

import { ApplicationNoteItem } from '../../../core/models/exceptions';
import { ExceptionsService } from '../../../core/services/exceptions.service';

/**
 * كاش مشترك لملاحظات المتقدم.
 * كلEndpoint بيرجّع ملاحظات المتقدم كلها مرة واحدة، فبنجيبها مرة ونوزّعها على الكروت،
 * مع منع تكرار الطلب أثناء التحميل أو خلال مدة الصلاحية.
 */
@Injectable({ providedIn: 'root' })
export class ApplicantNotesStore {
  private readonly subject = new BehaviorSubject<ApplicationNoteItem[]>([]);
  readonly notes$: Observable<ApplicationNoteItem[]> = this.subject.asObservable();

  private lastFetch = 0;
  private inFlight = false;
  private consumers = 0;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly exceptionsService: ExceptionsService) {}

  /** يُستدعى عند ظهور أي مكوّن نوتس — مؤقّت تحديث واحد مشترك لكل الصفحة بدل مؤقّت لكل كارت. */
  acquire(): void {
    this.consumers++;
    if (this.refreshTimer) return;
    this.refreshTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.ensureFresh(0);
    }, 60000);
  }

  release(): void {
    this.consumers = Math.max(0, this.consumers - 1);
    if (this.consumers === 0 && this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  ensureFresh(maxAgeMs = 30000): void {
    if (this.inFlight) return;
    if (Date.now() - this.lastFetch < maxAgeMs) return;

    this.inFlight = true;
    this.exceptionsService
      .getApplicantNotes()
      .pipe(finalize(() => {
        this.inFlight = false;
      }))
      .subscribe({
        next: (res: { success: boolean; data: ApplicationNoteItem[]; total: number }) => {
          this.lastFetch = Date.now();
          const notes = (res?.data || [])
            .filter(
              (n: ApplicationNoteItem) =>
                !!n && n.status !== 'archived' && !!(n.body || '').trim(),
            )
            .sort(
              (a: ApplicationNoteItem, b: ApplicationNoteItem) =>
                new Date(b.createdAt || 0).getTime() -
                new Date(a.createdAt || 0).getTime(),
            );
          this.subject.next(notes);
        },
        error: () => {
          /* فشل الشبكة لا يمنع الصفحة — نعرض آخر كاش موجود */
        },
      });
  }

  notesFor(applicationId: string | null | undefined): ApplicationNoteItem[] {
    if (!applicationId) return [];
    return this.subject.value.filter(
      (n) =>
        n.application === applicationId ||
        (n.targetType === 'application' && n.targetId === applicationId),
    );
  }

  /** ملاحظات المحكّم العامة — الموجهة لحسابه نفسه من غير طلب معيّن (تظهر فوق شبكة طلباته). */
  generalJudgeNotes(): ApplicationNoteItem[] {
    return this.subject.value.filter(
      (n) => n.targetType === 'judge' && !n.application,
    );
  }
}
