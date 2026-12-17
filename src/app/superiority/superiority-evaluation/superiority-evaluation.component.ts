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
import { Observable, Subject, forkJoin, of } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';

import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { groupReferenceFiles } from '../../core/award-form/reference-file-groups';
import { sortByConfig } from '../../core/award-form/config-order';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  getComponentErrorMessage,
  getErrorCode,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';

import {
  SuperiorityApplication,
  SuperiorityAttachment,
  SuperiorityEvaluationGroup,
  SuperiorityEvaluationInput,
  SuperiorityJudgeProgress,
  SuperiorityJournalEntry,
  SUPERIORITY_EVALUATION_GROUPS,
} from '../models/superiority.models';
import {
  ResearchEvaluationRow,
  ResearchEvaluationMode,
} from '../../core/award-form/research-evaluation-rows.component';
import {
  SUPERIORITY_SCIENCE_QUARTILE_MAX,
  scienceResearchTotals,
} from '../../core/award-form/award-scoring.config';
import { superiorityEvaluationRoute } from '../utils/superiority-routes';

type ActionBannerTone = 'info' | 'neutral';

const AWARD_SCOPE_LABELS: Record<string, string> = {
  isGlobal: 'عالمية',
  isRegional: 'إقليمية',
  isLocal: 'محلية',
};
const ITEM_TYPE_LABELS: Record<string, string> = {
  award: 'جوائز',
  grants: 'منح',
  patents: 'براءات اختراع',
  isInternational: 'هيئة علمية دولية',
  isSpecial: 'هيئة علمية متخصصة',
  isLocal: 'هيئة علمية محلية',
  isInternationalConference: 'مؤتمر دولي',
  isLocalConference: 'مؤتمر محلي',
  isOrganizing: 'تنظيم أو رئاسة جلسات',
  isInternationalArtsExhibition: 'معرض فني دولي',
  isLocalArtsExhibition: 'معرض فني محلي',
  internationalPublishing: 'نشر دولي',
  isSupervised: 'إشراف على رسائل',
  isThesis: 'تحكيم رسائل',
  isBook: 'تحكيم كتب',
  isMain: 'باحث رئيسي',
  isParticipant: 'باحث مشارك',
  isCenterOrLab: 'مركز/معمل',
  isUni: 'مشروع جامعي',
  publishedWorks: 'مؤلفات علمية تم نشرها في دور نشر دولية',
  communityActivities: 'أنشطة مجتمعية',
  administrativePositions: 'مناصب إدارية',
};

@Component({
  selector: 'app-superiority-evaluation',
  templateUrl: './superiority-evaluation.component.html',
  styleUrls: ['./superiority-evaluation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityEvaluationComponent implements OnInit, OnDestroy {

  /** تنزيل مرفق الطلب — نفس مسار صفحة التفاصيل. */
  downloadJudgeFile(url?: string | null, name?: string): void {
    if (!url) return;
    this.fileService
      .downloadAttachment({ url }, name || 'attachment')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => this.cdr.markForCheck(),
        error: () => this.cdr.markForCheck(),
      });
  }


  /** ملفات الطلب المرجعية مجمّعة بتسمية وعدّاد لكل بند. */
  get referenceFileGroups(): Array<{ label: string; count: number; files: any[] }> {
    const list: any[] = this.judgeAttachments;
    return groupReferenceFiles(list, (file: any) => this.attachmentSecondary(file) || file.category || file.itemType || 'ملف');
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  private readonly authService = inject(AuthService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  applicationId: string | null = null;
  application: SuperiorityApplication | null = null;
  myEvaluationId: string | null = null;

  loading = true;
  saving = false;
  confirmingSubmit = false;
  judgingBusy = false;
  error: string | null = null;

  groups: SuperiorityEvaluationGroup[] = sortByConfig('superiority', SUPERIORITY_EVALUATION_GROUPS.map((g) => ({
    ...g,
    title: this.groupTitle(g.key, g.title),
    maxTotal: this.groupMaxTotal(g.key, g.maxTotal),
    criteria: g.criteria.map((c) => ({ ...c })),
  })));

  /** أهداف الملاحظات: كل بند في الأقسام الثلاثة. */
  readonly noteTargets: ReadonlyArray<{ groupKey: string; path: string }> = this.groups.flatMap(
    (group) => group.criteria.map((criterion) => ({ groupKey: group.key, path: criterion.path })),
  );

  private groupTitle(key: string, fallback: string): string {
    const groups = this.formRules.form('superiorityEvaluation')?.groups ?? [];
    return groups.find((g) => g.key === key)?.title || fallback;
  }

  private groupMaxTotal(key: string, fallback: number): number {
    const groups = this.formRules.form('superiorityEvaluation')?.groups ?? [];
    const found = groups.find((g) => g.key === key);
    return typeof found?.maxTotal === 'number' ? found.maxTotal : fallback;
  }

  actionBanner: { tone: ActionBannerTone; title: string; message: string } | null = null;

  judgmentStatus: string | null = null;
  /** درجة المحكّم النهائية المحفوظة على تقييمه (myFinalScore). */
  mySavedFinalScore: number | null = null;
  readonly editableJudgmentStatuses = ['قيد المراجعة'];

  attachmentsOpen = false;

  readonly activityFilesGroupKey = 'scientificActivity';

  form!: FormGroup;
  notesForm!: FormGroup;

  researchEvaluations: ResearchEvaluationRow[] = [];
  readonly researchEvaluationMode: ResearchEvaluationMode = 'international';
  readonly researchScoreModel = 'science' as const;
  readonly researchScoreMax = SUPERIORITY_SCIENCE_QUARTILE_MAX;
  readonly researchMaxPerItem = 4;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id');
      this.applicationId = id;
      if (id) this.load(id);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private load(id: string): void {
    this.loading = true;
    this.error = null;

    forkJoin({
      app: this.service.getApplication(id),
      mine: this.service.getMyEvaluation(id),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: ({ app, mine }) => {
          this.application = app;
          this.buildForm();
          this.applyMyEvaluation(mine);
          this.researchEvaluations = this.buildResearchEvaluations(this.researchEvaluations);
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


  private buildForm(): void {
    const groups: Record<string, FormGroup> = {};

    for (const g of this.groups) {
      const fields: Record<string, ReturnType<FormBuilder['control']>> = {};
      for (const c of g.criteria) {
        fields[c.path] = this.fb.control<number | null>(null, {
          validators: [this.scoreValidator(c.path)],
        });
      }
      groups[g.key] = this.fb.group(fields);
    }

    this.form = this.fb.group(groups);

    const notes: Record<string, ReturnType<FormBuilder['control']>> = {};
    this.noteTargets.forEach((_, index) => {
      notes[`n${index}`] = this.fb.control('');
    });
    this.notesForm = this.fb.group(notes);
  }

  noteControlName(groupKey: string, path: string): string {
    const index = this.noteTargets.findIndex(
      (target) => target.groupKey === groupKey && target.path === path,
    );
    return `n${index < 0 ? 0 : index}`;
  }

  noteKeyOf(groupKey: string, path: string): string {
    return `${groupKey}.${path}`;
  }

  maxFor(path: string, fallback: number): number {
    const rule = this.formRules.field('superiorityEvaluation', path);
    return typeof rule?.max === 'number' ? rule.max : fallback;
  }

  hintFor(path: string, fallback: string): string {
    return this.formRules.hint('superiorityEvaluation', path) || fallback;
  }

  private scoreValidator(path: string) {
    return (control: { value: unknown }): Record<string, string> | null => {
      const raw = control.value;
      if (raw === null || raw === undefined || raw === '') return null;

      const max = this.maxFor(
        path,
        this.groups
          .flatMap((g) => g.criteria)
          .find((c) => c.path === path)?.max ?? 0,
      );

      const value = Number(raw);
      if (!Number.isFinite(value)) {
        return { numeric: this.formRules.errorMessage('superiorityEvaluation', path, 'type') };
      }
      if (value < 0) {
        return { min: this.formRules.errorMessage('superiorityEvaluation', path, 'min') };
      }
      if (value > max) {
        return { max: this.formRules.errorMessage('superiorityEvaluation', path, 'max') };
      }
      return null;
    };
  }

  scoreOf(groupKey: string, path: string): number | null {
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control) return null;
    const value = control.value;
    return value === null || value === undefined || value === '' ? null : Number(value);
  }

  /**
   * مجموعة الحقول الخاصة بقسم — تُربط بكل صف درجة مباشرة.
   * صفوف الدرجات تُبنى عبر `ngTemplateOutlet`، والقالب يُحلّ من موضعه الأصلي
   * (خارج `formGroupName`)، فبدون ربط صريح هنا يفشل `formControlName`
   * برسالة «Cannot find control with name» عند فتح الصفحة.
   */
  sectionForm(groupKey: string): FormGroup {
    return this.form.get(groupKey) as FormGroup;
  }

  maxOf(groupKey: string, path: string): number {
    const group = this.groups.find((g) => g.key === groupKey);
    const criterion = group?.criteria.find((c) => c.path === path);
    return this.maxFor(path, criterion?.max ?? 0);
  }

  criterionHint(path: string, fallback: string): string {
    return this.hintFor(path, fallback);
  }

  scoreError(groupKey: string, path: string): string {
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control?.errors) return '';
    for (const errorKey of Object.keys(control.errors)) {
      const message = this.formRules.errorMessage(
        'superiorityEvaluation',
        path,
        errorKey,
        control.errors[errorKey],
      );
      if (message) return message;
      const raw = control.errors[errorKey];
      if (typeof raw === 'string' && raw.trim()) return raw;
    }
    return '';
  }

  quantityOf(groupKey: string, path: string): number | null {
    if (groupKey === 'scipScore') {
      if (path === 'hindexScore') {
        const val = this.application?.internationalPublishing?.hIndex;
        return typeof val === 'number' ? val : null;
      }
      if (path === 'citationsScore') {
        const val = this.application?.internationalPublishing?.citations;
        return typeof val === 'number' ? val : null;
      }
    }
    return null;
  }

  /**
   * بيانات مختصرة لكل بند (عدد براءات الاختراع، أسماء الأنشطة والمناصب،
   * عدد الرسائل المشرف عليها...) — تُعرض أسفل وصف البند لتسهيل التقييم.
   */
  criterionDetails(
    groupKey: string,
    path: string,
  ): Array<{ label: string; value: string }> {
    const activity = (this.application as any)?.scientificActivity || {};
    const details: Array<{ label: string; value: string }> = [];

    if (groupKey === 'scientificActivity') {
      const aa = activity.academicActivities || {};
      const pushFlags = (holder: any, keys: string[]): void => {
        for (const key of keys) {
          const n = this.flagCount(holder?.[key]);
          if (n > 0) details.push({ label: ITEM_TYPE_LABELS[key] || key, value: String(n) });
        }
      };

      if (path === 'awardsGrantsPatents') {
        const agp = activity.awardsGrantsPatents || {};
        for (const [scopeKey, scopeLabel] of Object.entries(AWARD_SCOPE_LABELS)) {
          const holder = agp[scopeKey] || {};
          for (const kindKey of ['award', 'grants', 'patents']) {
            const n = this.flagCount(holder[kindKey]);
            if (n > 0) {
              details.push({ label: `${ITEM_TYPE_LABELS[kindKey]} ${scopeLabel}`, value: String(n) });
            }
          }
        }
      } else if (path === 'scientificBodyMembership') {
        pushFlags(activity.scientificBodyMembership, ['isInternational', 'isSpecial', 'isLocal']);
      } else if (path === 'conferenceParticipation') {
        pushFlags(activity.conferenceParticipation, [
          'isInternationalConference',
          'isLocalConference',
          'isOrganizing',
        ]);
      } else if (path === 'thesisSupervision') {
        const topItem = activity.thesisSupervision?.isSupervised;
        const aaItem = aa.thesisSupervision?.isSupervised;
        const item = this.flagCount(topItem) >= this.flagCount(aaItem) ? topItem : aaItem;
        const total = this.flagCount(item);
        if (total > 0) {
          details.push({ label: 'إجمالي الرسائل', value: String(total) });
        }
      } else if (path === 'publishedWorks') {
        const works = Array.isArray(activity.publishedWorks) && activity.publishedWorks.length
          ? activity.publishedWorks
          : aa.publishedWorks;
        this.pushCountMap(
          details,
          this.countBy(works, (entry: any) => this.publicationScopeLabel(entry?.scope)),
        );
      } else if (path === 'reviewActivities') {
        // النسختان مرآة لبعض: نأخذ العدد الأكبر من العلوية أو academicActivities.
        const reviewKeys = ['isInternational', 'isThesis', 'isBook'];
        const mergedReview = Object.fromEntries(
          reviewKeys.map((key) => [
            key,
            this.flagCount(activity.reviewActivities?.[key]) >=
            this.flagCount(aa.reviewActivities?.[key])
              ? activity.reviewActivities?.[key]
              : aa.reviewActivities?.[key],
          ]),
        );
        pushFlags(mergedReview, reviewKeys);
      } else if (path === 'fundedResearch') {
        pushFlags(activity.fundedResearch, ['isMain', 'isParticipant', 'isCenterOrLab', 'isUni']);
      } else if (path === 'communityActivities') {
        const list = Array.isArray(activity.communityActivities)
          ? activity.communityActivities
          : [];
        for (const item of list) {
          const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
            .map((title: any) => String(title || '').trim())
            .filter(Boolean);
          const count = Number(item?.count);
          const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
          for (const title of titles) {
            details.push({ label: 'نشاط', value: `${title}${suffix}` });
          }
        }
      }
      return details;
    }

    if (groupKey === 'internationalResearchEvaluationScore') {
      const journals = this.getJournals();
      if (journals.length > 0) {
        details.push({ label: 'عدد الأبحاث الدولية', value: String(journals.length) });
      }
      return details;
    }

    return [];
  }
  /**
   * بيانات الطلب المرجعية للقسم كله: حصيلة بنوده مجمّعة بلا تكرار،
   * تُعرض داخل صندوق القسم نفسه حتى لا يحتاج المحكّم مغادرة الصندوق.
   */
  sectionFacts(
    group: { key: string; criteria: Array<{ path: string }> } | null | undefined,
  ): Array<{ label: string; value: string }> {
    if (!group) return [];
    const out: Array<{ label: string; value: string }> = [];
    const seen = new Set<string>();
    for (const criterion of group.criteria) {
      for (const fact of this.criterionDetails(group.key, criterion.path) || []) {
        const id = `${fact.label}|${fact.value}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(fact);
      }
    }
    return out;
  }


  /** تصنيف البيان الإضافي: عدد / اسم / بيان عام — لضبط شكل العرض والتسمية. */
  detailKind(label: string, value: string): 'count' | 'name' | 'info' {
    const nameLabels = ['نشاط', 'منصب', 'اسم النشاط', 'اسم المنصب'];
    if (nameLabels.includes(String(label || '').trim())) return 'name';
    if (/^\+?\d+$/.test(String(value ?? '').trim())) return 'count';
    return 'info';
  }

  private flagCount(item: any): number {
    if (!item?.active) return 0;
    const count = Number(item.count);
    return Number.isFinite(count) && count > 0 ? count : 1;
  }

  private publicationScopeLabel(scope: any): string {
    const value = String(scope || '').trim();
    const labels: Record<string, string> = {
      international: 'كتب دولية',
      local: 'كتب محلية',
      chapter: 'فصول كتب',
      review: 'مراجعات',
    };
    return labels[value] || '';
  }

  private countBy(items: any, pick: (item: any) => string): Map<string, number> {
    const counts = new Map<string, number>();
    if (!Array.isArray(items)) return counts;
    for (const item of items) {
      const key = String(pick(item) || '').trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }

  private pushCountMap(
    details: Array<{ label: string; value: string }>,
    counts: Map<string, number>,
  ): void {
    for (const [label, count] of counts) {
      if (count > 0) details.push({ label, value: String(count) });
    }
  }

  private toWesternDigits(value: string): string {
    return value
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }

  private cleanScoreInput(input: HTMLInputElement): string {
    // توحيد الفاصلة العشرية (العربية/الفارسية/الفاصلة العادية) إلى نقطة،
    // حتى يقدر المحكّم يكتب 2.5 من الكيبورد مباشرة.
    const cleaned = this.toWesternDigits(input.value)
      .replace(/[٫٬,]/g, '.')
      .replace(/[^0-9.]/g, '')
      .slice(0, 6);
    if (cleaned !== input.value) input.value = cleaned;
    return cleaned;
  }

  private clampScoreInput(input: HTMLInputElement, max: number): void {
    if (this.cleanScoreInput(input) === '') {
      input.value = '';
      return;
    }
    const value = Number(input.value);
    const clamped = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), max);
    input.value = String(clamped);
  }

  onScoreInput(groupKey: string, path: string, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const control = this.form.get(`${groupKey}.${path}`);
    if (!input || !control) return;
    const cleaned = this.cleanScoreInput(input);
    if (cleaned === '') {
      control.setValue(null);
      control.markAsDirty();
      return;
    }
    // ننتظر اكتمال الكسر: لو المستخدم لسه كتب النقطة فقط (مثل «2.»)
    // لا نحدّث القيمة حتى لا يمسح Angular النقطة من الحقل.
    if (cleaned.endsWith('.')) return;
    const value = Number(cleaned);
    if (!Number.isFinite(value)) return;
    control.setValue(value);
    control.markAsDirty();
  }

  onScoreBlur(groupKey: string, path: string, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    this.clampScoreInput(input, this.maxOf(groupKey, path));
    this.onScoreInput(groupKey, path, event);
  }

  stepScore(groupKey: string, path: string, delta: number): void {
    if (!this.canEdit) return;
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control) return;
    const max = this.maxOf(groupKey, path);
    const next = Math.min(Math.max((Number(control.value) || 0) + delta, 0), max);
    control.setValue(next);
    control.markAsDirty();
    this.cdr.markForCheck();
  }

  dismissBanner(): void {
    this.actionBanner = null;
  }

  groupTotal(group: SuperiorityEvaluationGroup): number {
    const total = group.criteria.reduce(
      (sum, c) => sum + (this.scoreOf(group.key, c.path) ?? 0),
      0,
    );
    // تقريب لخانتين عشريتين لتجنّب أخطاء الفاصلة العائمة مع الأرقام العشرية.
    return Math.round(total * 100) / 100;
  }

  /** إجمالي القسم أ بعد تطبيق سقف القسم. */
  get sectionATotal(): number {
    return Math.min(this.aGroup?.maxTotal ?? 35, this.groupTotalByKey('scipScore'));
  }

  /** إجمالي القسم ب بعد تطبيق سقف القسم. */
  get sectionBTotal(): number {
    return Math.min(
      this.bGroup?.maxTotal ?? 30,
      this.groupTotalByKey('internationalResearchEvaluationScore'),
    );
  }

  /** إجمالي القسم ج بعد تطبيق سقف القسم. */
  get sectionCTotal(): number {
    return Math.min(this.cGroup?.maxTotal ?? 35, this.groupTotalByKey('scientificActivity'));
  }

  get sectionACapped(): boolean {
    return this.groupTotalByKey('scipScore') > (this.aGroup?.maxTotal ?? 35);
  }

  get sectionBCapped(): boolean {
    return this.groupTotalByKey('internationalResearchEvaluationScore') >
      (this.bGroup?.maxTotal ?? 30);
  }

  get sectionCCapped(): boolean {
    return this.groupTotalByKey('scientificActivity') > (this.cGroup?.maxTotal ?? 35);
  }

  get draftTotal(): number {
    const total = this.sectionATotal + this.sectionBTotal + this.sectionCTotal;
    return Math.min(100, Math.round(total * 100) / 100);
  }

  get totalCapped(): boolean {
    return this.sectionATotal + this.sectionBTotal + this.sectionCTotal > 100;
  }

  get filledCount(): number {
    return this.groups.reduce(
      (n, g) => n + g.criteria.filter((c) => this.scoreOf(g.key, c.path) !== null).length,
      0
    );
  }

  get criteriaCount(): number {
    return this.groups.reduce((n, g) => n + g.criteria.length, 0);
  }

  get hasUnsavedChanges(): boolean {
    return !!this.form?.dirty || !!this.notesForm?.dirty;
  }

  get hasEvaluation(): boolean {
    return !!this.myEvaluationId;
  }

  get canEdit(): boolean {
    if (!this.canEditDuringJudging) return false;
    return !this.hasEvaluation || this.editableJudgmentStatuses.includes(this.judgmentStatus ?? '');
  }

  get myJudgeProgress(): string {
    const judgeId = String(this.authService.getCurrentUser()?.id || '');
    const mine = (this.application?.judgeProgress || []).find((p: SuperiorityJudgeProgress) => {
      const raw = p.judgeId as unknown;
      const id =
        raw && typeof raw === 'object'
          ? String((raw as { _id?: string })._id || '')
          : String(raw || '');
      return id === judgeId;
    });
    return mine?.status || 'not_started';
  }

  get canEditDuringJudging(): boolean {
    return this.myJudgeProgress === 'started';
  }

  get judgeProgressLabel(): string {
    return this.formRules.judgeProgressLabel(this.myJudgeProgress);
  }

  get judgeProgressColor(): string {
    return this.formRules.judgeProgressColor(this.myJudgeProgress);
  }

  get lockedMessage(): string | null {
    if (this.myJudgeProgress === 'not_started') {
      return 'يجب بدء التحكيم أولًا — استخدم زر «بدء التحكيم» أعلى الصفحة قبل تقدير الدرجات.';
    }
    if (this.myJudgeProgress === 'finished') {
      return 'لقد أتممتَ التحكيم على هذا الطلب — لا يمكن تعديل التقييم.';
    }
    if (!this.hasEvaluation) return null;
    if (this.canEdit) return null;
    return `التقييم تم اعتماده بحالة "${this.judgmentStatus}" — غير مسموح بالتعديل بعد ذلك.`;
  }

  toggleAttachments(): void {
    this.attachmentsOpen = !this.attachmentsOpen;
  }

  /** مرفقات الطلب القابلة للعرض (لها رابط فعلي) — للمحكّم. */
  get judgeAttachments(): SuperiorityAttachment[] {
    return this.getAttachments().filter((file) => !!file.url);
  }

  fileLoadingUrl: string | null = null;

  isImageFile(url: string): boolean {
    return /\.(jpe?g|png|gif|webp)$/i.test(String(url || '').split('?')[0]);
  }

  isFileLoading(url: string): boolean {
    return this.fileLoadingUrl === url;
  }

  attachmentPrimary(file: SuperiorityAttachment): string {
    return file.originalName || file.category || 'ملف';
  }

  attachmentSecondary(file: SuperiorityAttachment): string {
    if (file.kind === 'research') {
      const label = `بحث ${(file.entryIndex ?? 0) + 1}`;
      return file.researchTitle ? `${label} — ${file.researchTitle}` : label;
    }
    const typeLabel = ITEM_TYPE_LABELS[file.itemType || ''] || file.category || '';
    return typeLabel;
  }

  getItemAttachments(): SuperiorityAttachment[] {
    return this.getAttachments().filter((file) => file.kind === 'item');
  }

  /* ══════════ جدول موحّد: الأنشطة + مرفقاتها ══════════ */

  get activitiesWithAttachments(): Array<{
    label: string;
    active: boolean;
    count: number | null;
    key: string;
    path: string;
    attachments: SuperiorityAttachment[];
  }> {
    const all = this.activeActivities;
    const typeOf = (f: SuperiorityAttachment) => (f.itemType || f.category || '').trim();

    // نستبعد الحاويات (isGlobal / isRegional / ...) ونحتفظ بالأوراق بس
    const leaves = all.filter((a) => !all.some((o) => o.path.startsWith(a.path + '.')));

    const rows = leaves.map((a) => {
      const parts = a.path.split('.');
      const scope =
        parts[0] === 'awardsGrantsPatents' && parts.length === 3
          ? AWARD_SCOPE_LABELS[parts[1]]
          : null;
      return {
        ...a,
        label: scope ? `${a.label} — ${scope}` : a.label,
        attachments: [] as SuperiorityAttachment[],
      };
    });

    // طابور ملفات لكل itemType بنفس ترتيب الـ backend
    const queues = new Map<string, SuperiorityAttachment[]>();
    for (const file of this.getItemAttachments()) {
      const t = typeOf(file);
      if (!queues.has(t)) queues.set(t, []);
      queues.get(t)!.push(file);
    }

    // كل صف ياخد ملف واحد من طابور نوعه
    for (const row of rows) {
      const file = queues.get(row.key)?.shift();
      if (file) row.attachments.push(file);
    }

    // البنود المتبقية من دون نشاط مطابق (publishedWorks, communityActivities, ...)
    const orphans = [...queues.values()].flat().map((file) => {
      const t = typeOf(file);
      return {
        label: ITEM_TYPE_LABELS[t] || t || 'مرفق نشاط',
        active: true,
        count: null,
        key: t,
        path: t,
        attachments: [file],
      };
    });

    return [...rows, ...orphans];
  }

  private applyMyEvaluation(payload: any): void {
    const evaluation = payload?.evaluation ?? payload ?? null;
    if (!evaluation?._id) {
      this.myEvaluationId = null;
      this.judgmentStatus = null;
      this.mySavedFinalScore = null;
      // لا تقييم محفوظ لهذا المحكّم على هذا الطلب: صفّر صفوف الأبحاث المحفوظة
      // في الذاكرة حتى لا تتسرب درجات طلب سابق إلى هذا الطلب.
      this.researchEvaluations = [];
      return;
    }

    this.myEvaluationId = evaluation._id;
    this.judgmentStatus = evaluation.statusOfJudgment ?? 'قيد المراجعة';
    const savedScore = evaluation.myFinalScore ?? evaluation.evaluation?.finalScore ?? null;
    this.mySavedFinalScore = typeof savedScore === 'number' ? savedScore : null;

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

    this.researchEvaluations =
      (scores as any).researchEvaluations || (evaluation as any).researchEvaluations || [];

    const notes = (scores as any).notes ?? (evaluation as any).notes;
    if (notes && typeof notes === 'object') {
      this.noteTargets.forEach((target, index) => {
        const text = notes[this.noteKeyOf(target.groupKey, target.path)];
        if (typeof text === 'string') {
          this.notesForm.get(`n${index}`)?.setValue(text, { emitEvent: false });
        }
      });
    }

    this.form.markAsPristine();
    this.notesForm.markAsPristine();
  }

  /* ══════════ أقسام الاستمارة (أ/ب/ج) ══════════ */

  get aGroup(): SuperiorityEvaluationGroup {
    return this.groups.find((g) => g.key === 'scipScore') as SuperiorityEvaluationGroup;
  }

  get bGroup(): SuperiorityEvaluationGroup {
    return this.groups.find(
      (g) => g.key === 'internationalResearchEvaluationScore',
    ) as SuperiorityEvaluationGroup;
  }

  get cGroup(): SuperiorityEvaluationGroup {
    return this.groups.find((g) => g.key === 'scientificActivity') as SuperiorityEvaluationGroup;
  }

  groupTotalByKey(key: string): number {
    const group = this.groups.find((g) => g.key === key);
    return group ? this.groupTotal(group) : 0;
  }

  /** هل قيمة البند فارغة؟ (لتظليل الحقول التي تحتاج إدخالًا) */
  isScoreMissing(groupKey: string, path: string): boolean {
    return this.scoreOf(groupKey, path) === null;
  }

  /** حرف القسم في الاستمارة الرسمية (أ / ب / ج …) — حسب ترتيب المجموعات. */
  sectionLetter(index: number): string {
    return ['أ', 'ب', 'ج', 'د'][index] || String(index + 1);
  }

  /** نسبة درجة البند من الحد الأقصى (لعرض شريط التقدم). */
  scorePercent(groupKey: string, path: string): number {
    const max = this.maxOf(groupKey, path);
    if (!max) return 0;
    return Math.min(100, Math.max(0, ((this.scoreOf(groupKey, path) ?? 0) / max) * 100));
  }

  /** إزاحة حلقة التقدم (محيط الدائرة 326.7). */
  donutOffset(): number {
    return 326.7 * (1 - this.progressPercent / 100);
  }

  get progressPercent(): number {
    return this.criteriaCount ? Math.round((this.filledCount / this.criteriaCount) * 100) : 0;
  }

  get judgeName(): string {
    const me: any = this.authService.getCurrentUser();
    return me?.fullName || me?.name || '—';
  }

  /** تمرير الشاشة إلى أول حقل درجة غير صالح بعد الفشل في الحفظ. */
  private focusFirstInvalid(): void {
    const input = document.querySelector<HTMLInputElement>('.he-score-input.ng-invalid');
    input?.focus();
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /** الحقول المطلوبة قبل «تقديم التقييم» (المسودة لا تتطلب شيئًا). */
  private missingForSubmit(): string[] {
    const missing: string[] = [];
    for (const group of this.groups) {
      for (const criterion of group.criteria) {
        if (this.scoreOf(group.key, criterion.path) === null) {
          missing.push(criterion.label);
        }
      }
    }
    return missing;
  }

  async submit(): Promise<void> {
    if (this.saving || this.confirmingSubmit || !this.canEdit) return;
    this.confirmingSubmit = true;
    this.cdr.markForCheck();
    const confirmed = await this.confirmationService.confirm(
      'هل ترغبون في تقديم التحكيم؟ لا يمكن تعديله بعد التقديم.',
      { title: 'تقديم التحكيم', confirmText: 'نعم، قدّم', cancelText: 'إلغاء', tone: 'primary' },
    );
    this.confirmingSubmit = false;
    this.cdr.markForCheck();
    if (confirmed) this.save('submit');
  }

  save(mode: 'draft' | 'submit', after?: () => void): void {
    if (!this.applicationId || this.saving || !this.canEdit) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      this.notificationService.showWarning(
        'في درجات خارج النطاق المسموح — يرجى مراجعة الحقول المميزة.',
        'التقييم غير صالح'
      );
      this.cdr.markForCheck();
      return;
    }

    if (mode === 'submit') {
      const missing = this.missingForSubmit();
      if (missing.length > 0) {
        this.notificationService.showWarning(
          `يُرجى إكمال الحقول المطلوبة قبل تقديم التقييم: ${missing.slice(0, 3).join('، ')}${
            missing.length > 3 ? '…' : ''
          }`,
          'التقييم غير مكتمل'
        );
        this.cdr.markForCheck();
        return;
      }
    }

    this.saving = true;
    this.actionBanner = null;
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
          this.myEvaluationId = evaluation?._id ?? existingId ?? null;
          this.judgmentStatus = evaluation?.statusOfJudgment ?? 'قيد المراجعة';

          if (!after) {
            this.notificationService.showSuccess(
              mode === 'draft'
                ? 'تم حفظ المسودة بنجاح.'
                : existingId
                  ? 'تم تقديم التقييم المعدّل بنجاح'
                  : 'تم تقديم التقييم بنجاح',
              'تم بنجاح'
            );
          }

          // بعد نجاح الحفظ/التقديم لا يوجد ما يستدعي تحذير الرجوع.
          this.form.markAsPristine();
          this.notesForm.markAsPristine();

          if (after) {
            after();
            return;
          }

          this.router.navigateByUrl(superiorityEvaluationRoute('judge', applicationId));
        },
        error: (err) => {
          const code = getErrorCode(err);
          const status = (err as { status?: number })?.status;

          if (code === 'ALREADY_EVALUATED' || (!code && status === 409)) {
            this.actionBanner = {
              tone: 'info',
              title: 'يوجد تقييم محفوظ بالفعل',
              message: 'تم حفظ تقييم لهذا الطلب من قبل. جارٍ تحديث الشاشة لعرض تقييمك.',
            };
            this.cdr.markForCheck();
            this.reload();
            return;
          }

          if (code === 'EVALUATION_LOCKED') {
            this.actionBanner = {
              tone: 'neutral',
              title: 'التقييم مقفول',
              message: 'تم اعتماد تقييمك ولا يمكن تعديله بعد الآن.',
            };
            this.cdr.markForCheck();
            this.reload();
            return;
          }

          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(
                err,
                mode === 'draft'
                  ? 'تعذّر حفظ المسودة، يُرجى المحاولة مرة أخرى.'
                  : 'تعذّر تقديم التحكيم، يُرجى المحاولة مرة أخرى.',
              ),
              mode === 'draft' ? 'تعذّر حفظ المسودة' : 'تعذّر تقديم التحكيم',
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  /* ══════════ الأبحاث الدولية (قسم ب) ══════════ */

  getJournals(): SuperiorityJournalEntry[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  get researchEntriesForEval(): Array<Record<string, any>> {
    return this.getJournals().map((journal: any) => ({
      label: journal?.researchTitle || journal?.journalTitle || '—',
    }));
  }

  private buildResearchEvaluations(saved: any[]): ResearchEvaluationRow[] {
    return this.getJournals().map((journal: any, index) => {
      const previous = saved?.[index] || {};
      // التصنيف والدرجة من تقييم المحكّم المحفوظ فقط؛ بلا حفظ يبدأ الصف فارغاً.
      const quartile = this.quartileLabel(previous.quartile);
      const role = this.roleLabel(previous.role);
      return {
        researchId: previous.researchId || journal?._id || null,
        role,
        quartile,
        councilRating: previous.councilRating ?? null,
        isSpecialized: previous.isSpecialized ?? null,
        score: typeof previous.score === 'number' ? previous.score : null,
        note: previous.note ?? null,
      };
    });
  }

  onResearchEvaluationsChange(rows: ResearchEvaluationRow[]): void {
    this.researchEvaluations = rows;
    const totals = scienceResearchTotals(rows);
    this.form
      .get('internationalResearchEvaluationScore.quartileScore')
      ?.setValue(totals.quartileScore);
    this.form
      .get('internationalResearchEvaluationScore.researchRoleScore')
      ?.setValue(totals.researchRoleScore);
    this.form.markAsDirty();
    this.cdr.markForCheck();
  }

  /** توحيد قيمة Quartile القادمة من الباك (q1/Q1/1) إلى تسمية القائمة. */
  private quartileLabel(value?: string | null): string | null {
    const key = String(value ?? '').trim().toLowerCase();
    if (key === 'q1' || key === '1') return 'Q1';
    if (key === 'q2' || key === '2') return 'Q2';
    if (key === 'q3' || key === '3') return 'Q3';
    if (key === 'q4' || key === '4') return 'Q4';
    return value ? String(value) : null;
  }

  /** توحيد دور الباحث القادم من الباك (first_author/باحث وحيد...) لتسمية القائمة. */
  private roleLabel(value?: string | null): string | null {
    const key = String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/[ًٌٍَُِّْـ]/g, '')
      .replace(/[_-]+/g, ' ');
    if (!key) return null;
    if (key.includes('first') || key.includes('single') || key.includes('وحيد') || key === 'author') {
      return 'باحث وحيد';
    }
    if (key.includes('correspond') || key.includes('مراسل')) return 'باحث مراسل';
    if (
      key.includes('other') ||
      key.includes('coauthor') ||
      key.includes('co author') ||
      key.includes('مشارك') ||
      key.includes('غير ذلك')
    ) {
      return 'باحث مشارك';
    }
    return String(value);
  }

  private buildPayload(): SuperiorityEvaluationInput {
    const out: Record<string, unknown> = {};

    for (const g of this.groups) {
      const bucket: Record<string, number> = {};
      for (const c of g.criteria) {
        const value = this.scoreOf(g.key, c.path);
        if (value !== null) bucket[c.path] = value;
      }
      if (Object.keys(bucket).length > 0) out[g.key] = bucket;
    }

    const notes: Record<string, string> = {};
    this.noteTargets.forEach((target, index) => {
      const text = String(this.notesForm?.get(`n${index}`)?.value || '').trim();
      if (text) notes[this.noteKeyOf(target.groupKey, target.path)] = text;
    });
    if (Object.keys(notes).length > 0) out['notes'] = notes;

    const researchRows = this.researchEvaluations.filter((row) => row.researchId);
    if (researchRows.length > 0) out['researchEvaluations'] = researchRows;

    return out as SuperiorityEvaluationInput;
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

  getAttachments(): SuperiorityAttachment[] {
    return this.application?.attachments || [];
  }

  getPublishingImage(): string | null {
    return this.application?.internationalPublishing?.file || null;
  }


  /* ══════════ عرض البيانات (أنشطة / مناصب / محكمون) ══════════ */

  get activeActivities(): {
    label: string; count: number | null; active: boolean;
    key: string; path: string; entryIndex: number | null;
  }[] {
    const activity = (this.application as any)?.scientificActivity;
    if (!activity || typeof activity !== 'object') return [];

    const out: any[] = [];
    const visit = (node: any, path: string[], entryIndex: number | null) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach((item, i) => visit(item, path, i));
        return;
      }
      if (typeof node.active === 'boolean') {
        const key = path[path.length - 1];
        out.push({
          label: ITEM_TYPE_LABELS[key] || key || 'نشاط',
          count: typeof node.count === 'number' ? node.count : null,
          active: node.active,
          key,
          path: path.join('.'),
          entryIndex,
        });
      }
      for (const [k, value] of Object.entries(node)) {
        if (k === 'active' || k === 'count') continue;
        visit(value, [...path, k], null);
      }
    };
    visit(activity, [], null);
    return out;
  }

  get communityActivities(): { title: string; count: number | null; file: string | null }[] {
    const activities = (this.application as any)?.scientificActivity?.communityActivities;
    if (!Array.isArray(activities)) return [];
    return activities.map((a: any) => ({
      title: Array.isArray(a?.title) ? a.title.join('، ') : a?.title || '—',
      count: typeof a?.count === 'number' ? a.count : null,
      file: a?.file || null,
    }));
  }

  get administrativePositions(): { title: string; file: string | null }[] {
    const positions = (this.application as any)?.scientificActivity?.administrativePositions;
    if (!Array.isArray(positions)) return [];
    return positions.map((p: any) => ({
      title: Array.isArray(p?.title) ? p.title.join('، ') : p?.title || '—',
      file: p?.file || null,
    }));
  }

  get judgesList(): { name: string; email: string | null; status: string; statusLabel: string }[] {
    const list = this.application?.judgmentIds || [];
    return list
      .map((entry: any) => (typeof entry === 'string' ? { _id: entry } : entry))
      .filter((j: any) => j && j._id)
      .map((j: any) => {
        const id = String(j._id);
        const progress = (this.application?.judgeProgress || []).find((p) => {
          const raw = p.judgeId as unknown;
          const pid =
            raw && typeof raw === 'object'
              ? String((raw as { _id?: string })._id || '')
              : String(raw || '');
          return pid === id;
        });
        const status = progress?.status || 'not_started';
        return {
          name: j.fullName || '—',
          email: j.email || null,
          status,
          statusLabel: this.formRules.judgeProgressLabel(status),
        };
      });
  }

  viewFile(url?: string | null, name?: string): void {
    if (!url || this.fileLoadingUrl) return;
    this.fileLoadingUrl = url;
    this.cdr.markForCheck();
    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.fileLoadingUrl = null;
          this.previewService.open(blob, name || 'ملف');
          this.cdr.markForCheck();
        },
        error: async (err) => {
          this.fileLoadingUrl = null;
          this.cdr.markForCheck();
          if (!isErrorPresentedGlobally(err)) {
            const message = await this.fileService.parseBlobError(err);
            this.notificationService.showError(message || 'تعذر فتح الملف');
          }
        },
      });
  }

  /* ══════════ بدء / إنهاء التحكيم ══════════ */

  startJudging(): void {
    if (!this.applicationId || this.judgingBusy) return;
    if (this.myJudgeProgress !== 'not_started') return;

    this.confirmationService.confirmAction('startJudging').then((confirmed) => {
      if (!confirmed) return;
      this.runJudgingAction(
        this.service.startJudging(this.applicationId!),
        'started',
      );
    });
  }

  finishJudging(): void {
    if (!this.applicationId || this.judgingBusy || this.saving) return;
    if (this.myJudgeProgress !== 'started') return;

    this.confirmationService.confirmAction('finishJudging').then((confirmed) => {
      if (!confirmed) return;
      // إنهاء التحكيم يشترط وجود تقييم محفوظ — نحفظ أي تغييرات أولًا ثم ننهي.
      if (!this.myEvaluationId || this.hasUnsavedChanges) {
        this.save('draft', () => this.runFinishJudging());
      } else {
        this.runFinishJudging();
      }
    });
  }

  private runFinishJudging(): void {
    this.runJudgingAction(
      this.service.finishJudging(this.applicationId!),
      'finished',
    );
  }

  private runJudgingAction(
    request: Observable<SuperiorityApplication>,
    status: 'started' | 'finished',
  ): void {
    this.judgingBusy = true;
    this.cdr.markForCheck();

    request
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgingBusy = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          if (app) this.application = app;
          this.notificationService.showSuccess(
            status === 'finished'
              ? 'تم إنهاء التحكيم بنجاح'
              : 'تم بدء التحكيم بنجاح',
            'تم بنجاح',
          );
          this.reload();
        },
        error: (err) => {
          const code = getErrorCode(err);
          if (code === 'JUDGING_ALREADY_FINISHED') {
            this.actionBanner = {
              tone: 'info',
              title: 'التحكيم منتهٍ بالفعل',
              message: 'تم إنهاء التحكيم على هذا الطلب بالفعل.',
            };
            this.reload();
            return;
          }
          if (code === 'JUDGING_EVALUATION_REQUIRED') {
            this.notificationService.showWarning(
              'يجب حفظ التقييم أولًا قبل إنهاء التحكيم.',
              'التقييم غير محفوظ',
            );
            this.cdr.markForCheck();
            return;
          }
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل تحديث حالة التحكيم'),
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  async goBack(): Promise<void> {
    const id = this.applicationId;
    if (this.hasUnsavedChanges) {
      const confirmed = await this.confirmationService.confirm(
        'لديكم تغييرات غير محفوظة. هل ترغبون في الرجوع إلى الطلب دون حفظها؟',
        { title: 'الرجوع إلى الطلب', confirmText: 'رجوع دون حفظ', cancelText: 'إلغاء', tone: 'danger' },
      );
      if (!confirmed) return;
    }
    if (!id) {
      this.router.navigateByUrl('/judge/superiority-applications');
      return;
    }
    this.router.navigateByUrl(`/judge/superiority-applications/${id}`);
  }

  reload(): void {
    const id = this.applicationId;
    if (!id) return;
    this.load(id);
  }

  trackByRow(index: number, row: any): string {
    return `${row.path}_${index}`;
  }

  trackByFile(index: number, file: SuperiorityAttachment): string {
    return file.url || String(index);
  }
}
