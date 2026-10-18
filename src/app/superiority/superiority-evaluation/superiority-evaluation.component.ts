import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { catchError, finalize, switchMap, takeUntil } from 'rxjs/operators';

import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { getComponentErrorMessage, isErrorPresentedGlobally } from '../../core/utils/error-presentation';

import {
  SuperiorityApplication,
  SuperiorityEvaluationGroup,
  SuperiorityEvaluationInput,
  SUPERIORITY_EVALUATION_GROUPS,
  SUPERIORITY_STATUS_LABELS,
  SuperiorityStatus,
} from '../models/superiority.models';
import { superiorityEvaluationRoute } from '../utils/superiority-routes';

/**
 * ✅ SuperiorityEvaluationComponent — نموذج تقييم المحكّم
 * ==================================================================
 * مبني **على الـcontract الحقيقي** من
 * `validators/superiority/generalEvaluationValidators.js`:
 *
 *   • 3 أقسام، 12 معيار
 *   • كل الدرجات **اختيارية** (`.optional()`) وبين 0 والحد الأقصى
 *   • **مافيش `total` ولا `finalScore`** — السيرفر بيحسب الإجماليات،
 *     فما بنحسبهاش ولا بنبعتها
 *   • **مافيش حالة** — الباك بيسجّل "قيد المراجعة" أوتوماتيك
 *
 * ⚠️ بعتمد على `GET|POST|PUT /:id/evaluations…` بتوع الـSuperiority
 *    بس (مافيش أي استدعاء للنشر العلمي هنا).
 */
@Component({
  selector: 'app-superiority-evaluation',
  templateUrl: './superiority-evaluation.component.html',
  styleUrls: ['./superiority-evaluation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityEvaluationComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  applicationId: string | null = null;
  application: SuperiorityApplication | null = null;
  /** ✅ معرّف تقييم المحكّم الحالي (لو بيعدّل) */
  myEvaluationId: string | null = null;

  loading = true;
  saving = false;
  error: string | null = null;

  /** ✅ الأقسام من الـmodels — مصدر واحد للحقيقة */
  readonly groups: readonly SuperiorityEvaluationGroup[] = SUPERIORITY_EVALUATION_GROUPS;

  /**
   * ✅ حالة التقييم بتاعة المحكّم (عربي، من `statusOfJudgment`).
   * - `null` = لسه مابداعش تقييم
   * - `'قيد المراجعة'` = بيقدر يعدّل
   * - غير كده = مقفول (الباك بيرفض PUT بـ403)
   */
  judgmentStatus: string | null = null;
  readonly editableJudgmentStatuses = ['قيد المراجعة'];

  form!: FormGroup;

  /* ============================================================
     Lifecycle
     ============================================================ */

  ngOnInit(): void {
    this.buildForm();

    this.route.paramMap
      .pipe(
        takeUntil(this.destroy$),
        switchMap((params) => {
          const id = params.get('id');
          this.applicationId = id;
          if (!id) {
            this.loading = false;
            this.error = 'معرّف الطلب غير موجود';
            return of(null);
          }
          this.loading = true;
          this.error = null;
          // ⚠️ بالتوازي: الطلب + تقييمي
          return of(id);
        }),
        switchMap((id) =>
          id
            ? this.service.getApplication(id).pipe(
                switchMap((app) => {
                  this.application = app;
                  return this.service.getMyEvaluation(id);
                }),
                catchError((err) => {
                  if (!isErrorPresentedGlobally(err)) {
                    this.error = getComponentErrorMessage(
                      err,
                      'تعذر تحميل بيانات التقييم',
                    );
                  }
                  return of(null);
                }),
                finalize(() => {
                  this.loading = false;
                  this.cdr.markForCheck();
                })
              )
            : of(null)
        )
      )
      .subscribe((payload) => {
        if (payload) this.applyMyEvaluation(payload);
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Form
     ============================================================ */

  /**
 * ✅ يبني الـForm من نفس الـgroups اللي بتعرض في الـtemplate.
 *
 * ⚠️ لازم نستخدم `fb.group(fields)` **صريح** لكل قسم.
 *    لو حدّى الـobject العادي `{ hindexScore: FormControl }` جوه
 *    `fb.group({...})`،Angular بيعتبره **قيمة واحدة** (FormControl
 *    وقيمته الـobject كله) مش FormGroup — فـ`[formGroupName]`
 *    و`formControlName` ميتملوش، والـform يبقى ميّتة.
 */
  private buildForm(): void {
    const groups: Record<string, FormGroup> = {};

    for (const g of this.groups) {
      const fields: Record<string, ReturnType<FormBuilder['control']>> = {};
      for (const c of g.criteria) {
        fields[c.path] = this.fb.control<number | null>(null, {
          validators: [this.scoreValidator(c.max)],
        });
      }
      groups[g.key] = this.fb.group(fields);
    }

    this.form = this.fb.group(groups);
  }

  /** ✅ 0 ≤ score ≤ max (ويسمح بـnull/فاضي لأن الحقل optional في الباك) */
  private scoreValidator(max: number) {
    return (control: { value: unknown }): Record<string, string> | null => {
      const raw = control.value;
      if (raw === null || raw === undefined || raw === '') return null;

      const value = Number(raw);
      if (!Number.isFinite(value)) return { numeric: 'أدخل رقم صحيح' };
      if (value < 0) return { min: 'الدرجة لا يمكن أن تكون سالبة' };
      if (value > max) return { max: `الدرجة أكبر من الحد المسموح (${max})` };
      return null;
    };
  }

  /** ✅ القيمة الحالية لمعيار معيّن */
  scoreOf(groupKey: string, path: string): number | null {
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control) return null;
    const value = control.value;
    return value === null || value === undefined || value === '' ? null : Number(value);
  }

  /**
   * ✅ مجموع القسم — **للعرض فقط**.
   *
   * ⚠️ السيرفر هو اللي بيحسب الإجماليات
   *    ("الإجماليات بتتحسب في السيرفر")، فده مجرد
   *    feedback للمستخدم وهو بيكتب، ومش بنبعته في الـpayload.
   */
  groupTotal(group: SuperiorityEvaluationGroup): number {
    return group.criteria.reduce((sum, c) => sum + (this.scoreOf(group.key, c.path) ?? 0), 0);
  }

  /** ✅ المجموع الكلي — للعرض فقط (مش بنبعته) */
  get draftTotal(): number {
    return this.groups.reduce((sum, g) => sum + this.groupTotal(g), 0);
  }

  /** ✅ كل المعايير اللي اتملأت */
  get filledCount(): number {
    return this.groups.reduce(
      (n, g) => n + g.criteria.filter((c) => this.scoreOf(g.key, c.path) !== null).length,
      0
    );
  }

  get criteriaCount(): number {
    return this.groups.reduce((n, g) => n + g.criteria.length, 0);
  }

  /* ============================================================
     Evaluation state
     ============================================================ */

  /** ✅ في تقييم محفوظ؟ */
  get hasEvaluation(): boolean {
    return !!this.myEvaluationId;
  }

  /** ✅ التقييم قابل للتعديل؟ (لسه "قيد المراجعة") */
  get canEdit(): boolean {
    return !this.hasEvaluation || this.editableJudgmentStatuses.includes(this.judgmentStatus ?? '');
  }

  /** ✅ سبب القفل (لعرضه للمستخدم بدل ما يفهم إن في bug) */
  get lockedMessage(): string | null {
    if (!this.hasEvaluation) return null;
    if (this.canEdit) return null;
    return `التقييم تم اعتماده بحالة "${this.judgmentStatus}" — مش مسموح التعديل بعد كده.`;
  }

  /** ✅ يملأ الـForm من تقييم المحكّم المحفوظ */
  private applyMyEvaluation(payload: any): void {
    const evaluation = payload?.evaluation ?? payload ?? null;
    if (!evaluation?._id) {
      this.myEvaluationId = null;
      this.judgmentStatus = null;
      return;
    }

    this.myEvaluationId = evaluation._id;
    this.judgmentStatus = evaluation.statusOfJudgment ?? 'قيد المراجعة';

    const scores = evaluation.evaluation || {};
    for (const g of this.groups) {
      const bucket = (scores as any)[g.key] || {};
      for (const c of g.criteria) {
        const value = bucket[c.path];
        this.form.get(`${g.key}.${c.path}`)?.setValue(
          typeof value === 'number' ? value : null
        );
      }
    }
  }

  /* ============================================================
     Save
     ============================================================ */

  submit(): void {
    if (!this.applicationId || this.saving || !this.canEdit) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notificationService.showWarning(
        'في درجات خارج النطاق المسموح — راجع الحقول المميزة.',
        'التقييم غير صالح'
      );
      return;
    }

    this.saving = true;
    const payload = this.buildPayload();
    const applicationId = this.applicationId;
    const existingId = this.myEvaluationId;

    const request$ = existingId
      ? this.service.updateMyEvaluation(applicationId, existingId, payload)
      : this.service.createEvaluation(applicationId, payload);

    request$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (evaluation) => {
          // ⚠️ بعد الحفظ بيرجع نفس التقييم بحالة "قيد المراجعة"
          this.myEvaluationId = evaluation?._id ?? existingId ?? null;
          this.judgmentStatus = evaluation?.statusOfJudgment ?? 'قيد المراجعة';

          this.notificationService.showSuccess(
            existingId ? 'تم تعديل التقييم بنجاح' : 'تم حفظ التقييم بنجاح',
            'تم بنجاح'
          );

          // ✅ نرجع للتفاصيل (الـstate اتحدّث في السيرفر)
          this.router.navigateByUrl(superiorityEvaluationRoute('judge', applicationId));
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل حفظ التقييم')
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * ✅ يبني الـpayload **بالضبط** كما الـZod متوقع:
   *   `{ evaluation: { scipScore, internationalResearchEvaluationScore, scientificActivity } }`
   *
   * ⚠️ بنشيل الحقول الفاضية (null) لأن الحقول optional، وبنضمن إن
   *    **مافيش** `total` / `finalScore` / `status` في الـbody.
   */
  private buildPayload(): SuperiorityEvaluationInput {
    const out: Record<string, Record<string, number>> = {};

    for (const g of this.groups) {
      const bucket: Record<string, number> = {};
      for (const c of g.criteria) {
        const value = this.scoreOf(g.key, c.path);
        if (value !== null) bucket[c.path] = value;
      }
      // ⚠️ لو القسم فاضي خالص، سيبه مش موجود (optional)
      if (Object.keys(bucket).length > 0) out[g.key] = bucket;
    }

    return out as SuperiorityEvaluationInput;
  }

  /* ============================================================
     Display helpers
     ============================================================ */

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status] ?? status;
  }

  formatDate(value?: string | null, fallback = '-'): string {
    if (!value) return fallback;
    const date = new Date(value);
    if (isNaN(date.getTime())) return fallback;
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  getAwardTitle(): string {
    const award: any = this.application?.awardId;
    return award && typeof award === 'object' ? award.title || '—' : '—';
  }

  getApplicantName(): string {
    const applicant: any = this.application?.applicantId;
    return applicant && typeof applicant === 'object'
      ? applicant.fullName || applicant.email || '—'
      : '—';
  }

  getJournals(): any[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getAttachments(): any[] {
    return this.application?.attachments || [];
  }

  viewFile(url?: string | null, name?: string): void {
    if (!url) return;
    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => this.previewService.open(blob, name || 'ملف'),
        error: async (err) => {
          if (!isErrorPresentedGlobally(err)) {
            const message = await this.fileService.parseBlobError(err);
            this.notificationService.showError(message || 'تعذر فتح الملف');
          }
        },
      });
  }

  goBack(): void {
    const id = this.applicationId;
    if (!id) {
      this.router.navigateByUrl('/judge/superiority-applications');
      return;
    }
    this.router.navigateByUrl(
      `/judge/superiority-applications/${id}`
    );
  }

  /** ✅ إعادة تحميل الطلب + تقييمي (من غير تغيير المسار) */
  reload(): void {
    const id = this.applicationId;
    if (!id) return;

    this.loading = true;
    this.error = null;

    this.service
      .getApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        switchMap((app) => {
          this.application = app;
          return this.service.getMyEvaluation(id);
        }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (payload) => {
          this.applyMyEvaluation(payload);
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'تعذر تحميل بيانات التقييم');
          }
          this.cdr.markForCheck();
        },
      });
  }
}