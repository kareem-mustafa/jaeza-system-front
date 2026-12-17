import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormArray, FormGroup, Validators } from '@angular/forms';
import { Observable, Subject, forkJoin, of } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';

import { HumanEncouragingService } from '../services/encouraging-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { groupReferenceFiles } from '../../core/award-form/reference-file-groups';
import { sortByConfig } from '../../core/award-form/config-order';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { AuthService } from '../../core/services/auth.service';
import {
  getComponentErrorMessage,
  getErrorCode,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';

import {
  HumanEncouragingApplication,
  HumanEvaluationGroup,
  HumanEvaluationInput,
  HumanJournalEntry,
  HumanJudgeProgress,
  HUMAN_EVALUATION_GROUPS,
} from '../models/encouraging-human.models';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { humanDetailsRoute, humanEvaluationRoute } from '../utils/encouraging-human-routes';

type ActionBannerTone = 'info' | 'neutral';
type ResearchPath = 'researchScore' | 'researcherRoleScore';

/** مجموعة النشر العلمي الدولي (القسم أ) — درجتان تُحسبان تلقائيًا من الصفوف. */
const PUBLISHING_GROUP = 'publishing';
const COUNCIL_PATH = 'councilApprovedResearchScore';
const INTERNATIONAL_PATH = 'internationalResearchScore';
const COUNCIL_CAP = 25;
const INTERNATIONAL_CAP = 35;
const PUBLISHING_CAP = 60;
const MAX_PAPERS_PER_TABLE = 5;
const ROLE_POINTS: readonly number[] = [2, 1, 0.5];

@Component({
  selector: 'app-encouraging-human-evaluation',
  templateUrl: './encouraging-human-evaluation.component.html',
  styleUrls: ['./encouraging-human-evaluation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanEncouragingEvaluationComponent implements OnInit, OnDestroy {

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
    const list: any[] = this.getAttachments();
    return groupReferenceFiles(list, (file: any) => file.type || file.category || file.itemType || 'ملف');
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(HumanEncouragingService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly formRules = inject(FormRulesService);
  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);

  applicationId: string | null = null;
  application: HumanEncouragingApplication | null = null;
  myEvaluationId: string | null = null;

  loading = true;
  saving = false;
  confirmingSubmit = false;
  judgingBusy = false;
  error: string | null = null;

  groups: HumanEvaluationGroup[] = sortByConfig('encouragingHuman', HUMAN_EVALUATION_GROUPS.map((g) => ({
    ...g,
    criteria: g.criteria.map((c) => ({ ...c })),
  })));

  actionBanner: { tone: ActionBannerTone; title: string; message: string } | null = null;

  judgmentStatus: string | null = null;
  /** درجة المحكّم النهائية المحفوظة على تقييمه (myFinalScore). */
  mySavedFinalScore: number | null = null;
  readonly editableJudgmentStatuses = ['قيد المراجعة'];

  form!: FormGroup;
  notesForm!: FormGroup;

  /** أهداف الملاحظات: بنود القسم ب فقط (القسم أ درجاته من صفوف الأبحاث). */
  readonly noteTargets: ReadonlyArray<{ groupKey: string; path: string }> = [
    { groupKey: 'scientificActivity', path: 'awardsGrantsPatents' },
    { groupKey: 'scientificActivity', path: 'scientificBodyMembership' },
    { groupKey: 'scientificActivity', path: 'conferenceParticipation' },
    {
      groupKey: 'scientificActivity',
      path: 'publishedWorks_reviewActivities_thesisSupervision',
    },
    { groupKey: 'scientificActivity', path: 'fundedResearch' },
    { groupKey: 'scientificActivity', path: 'communityActivities' },
  ];

  /** درجات كل بحث (researchScores) — مطابق للباك. */
  researchScoresForm: FormArray = this.fb.array([]);

  // حدود أطوال الملاحظات — مطابقة لحدود الباك (zod) حتى ما يفشلش الحفظ بعد الكتابة.
  private readonly SECTION_NOTE_MAX = 1000;
  private readonly RESEARCH_NOTE_MAX = 2000;

  /* ══════════ دورة الحياة والتحميل ══════════ */

  ngOnInit(): void {
    // بناء الفورمات فورًا قبل وصول البيانات — الهيدر يعرض بيانات المحكّم
    // من ملفه الشخصي، وأي ربط قبل البناء كان يكسر الترندر (صفحة بايظة
    // مع «حدث خطأ غير متوقع») عند فتح الصفحة بسرعة.
    this.buildForm();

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
        }),
      )
      .subscribe({
        next: ({ app, mine }) => {
          // data فاضية من السيرفر (نجاح بدون بيانات) = صفحة بيضاء بدون رسالة —
          // نتعامل معها كخطأ تحميل عادي بكارت الخطأ وزر إعادة المحاولة
          if (!app) {
            this.error = 'تعذّر تحميل بيانات التقييم';
            this.cdr.markForCheck();
            return;
          }
          this.application = app;
          this.buildForm();
          this.rebuildResearchScoresForm(mine);
          this.applyMyEvaluation(mine);
          this.syncPublishingScore();
          this.cdr.markForCheck();
        },
        error: (err) => {
          // الخطأ الصامت (مثل فشل getMyEvaluation غير 404) كان بيسيب الصفحة
          // بيضاء — كارت الخطأ يظهر دايمًا بغض النظر عن العرض العالمي
          this.error = getComponentErrorMessage(err, 'تعذّر تحميل بيانات التقييم');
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
      notes[`n${index}`] = this.fb.control('', Validators.maxLength(this.SECTION_NOTE_MAX));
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

  /* ══════════ درجات الأبحاث (القسم أ) ══════════ */

  get researchEntries(): Array<{ id: string; title: string; fromCouncil: boolean }> {
    const app = this.application as any;
    const rows: Array<{ id: string; title: string; fromCouncil: boolean }> = [];
    // حد أقصى 5 أبحاث في كل جدول — لو الطلب فيه أكثر تُعرض أول 5 فقط.
    (app?.councilApprovedResearch || []).slice(0, MAX_PAPERS_PER_TABLE).forEach((e: any) =>
      rows.push({
        id: String(e?._id || ''),
        title:
          e?.researchTitle ||
          e?.journalTitle ||
          'بحث مقيم من المجلس الأعلى',
        fromCouncil: true,
      }),
    );
    (app?.internationalResearchEvaluation || [])
      .slice(0, MAX_PAPERS_PER_TABLE)
      .forEach((e: any) =>
        rows.push({
          id: String(e?._id || ''),
          title: e?.researchTitle || e?.journalTitle || 'بحث مقيم دوليًا',
          fromCouncil: false,
        }),
      );
    return rows;
  }

  /** الطلب فيه أبحاث أكثر من حد الجدول (5) — تُعرض أول 5 مع تحذير. */
  get excessPapersWarning(): boolean {
    const app = this.application as any;
    return (
      (app?.councilApprovedResearch?.length || 0) > MAX_PAPERS_PER_TABLE ||
      (app?.internationalResearchEvaluation?.length || 0) > MAX_PAPERS_PER_TABLE
    );
  }

  /** الدرجة العظمى لبحث دولي (جدول الأرباع: أقصى 7). */
  get RESEARCH_SCORE_MAX(): number {
    return this.formRules.internationalResearchScoreMax || 7;
  }

  /** الدرجة العظمى لبحث مجلس (جدول المجلس في الملف الرسمي: أقصى 5). */
  get RESEARCH_COUNCIL_MAX(): number {
    return this.formRules.councilResearchScoreMax || 5;
  }

  get RESEARCH_ROLE_MAX(): number {
    return this.formRules.researcherRoleScoreMax || 2;
  }

  researchMaxFor(fromCouncil: boolean): number {
    return fromCouncil ? this.RESEARCH_COUNCIL_MAX : this.RESEARCH_SCORE_MAX;
  }

  /** تفاصيل إضافية للبحث توضّح بياناته وتفسّر سبب الدرجة (تظهر للمحكّم). */
  researchDetails(entry: any): Array<{ label: string; value: string }> {
    if (!entry) return [];
    const details: Array<{ label: string; value: string }> = [];
    const year = entry.publishDate
      ? new Date(entry.publishDate).getFullYear()
      : null;
    if (year) details.push({ label: 'سنة النشر', value: String(year) });
    if (entry.pageCountFrom || entry.pageCountTo) {
      details.push({
        label: 'الصفحات',
        value: `${entry.pageCountFrom || '—'} – ${entry.pageCountTo || '—'}`,
      });
    }
    if (
      entry.impactFactor !== null &&
      entry.impactFactor !== undefined &&
      entry.impactFactor !== ''
    ) {
      details.push({
        label: 'معامل التأثير',
        value: String(entry.impactFactor),
      });
    }
    if (entry.isScopusIndexed !== undefined && entry.isScopusIndexed !== null) {
      details.push({
        label: 'الفهرسة الدولية (Scopus/WOS)',
        value: entry.isScopusIndexed ? 'مفهرس' : 'غير مفهرس',
      });
    }
    if (entry.isSpecialized !== undefined && entry.isSpecialized !== null) {
      details.push({
        label: 'نوع المجلة',
        value: entry.isSpecialized ? 'متخصصة' : 'غير متخصصة',
      });
    }
    if (entry.journal_ISSN) {
      details.push({ label: 'ISSN', value: String(entry.journal_ISSN) });
    }
    if (entry.DOIFactor) {
      details.push({ label: 'DOI', value: String(entry.DOIFactor) });
    }
    return details;
  }

  /**
   * بيانات مختصرة لكل بند من بنود النشاط العلمي/المجتمعي — تُعرض كـ chips
   * أسفل وصف البند لتوضيح ما قدّمه المتقدّم وتسهيل تقدير الدرجة.
   */
  criterionDetails(
    groupKey: string,
    path: string,
  ): Array<{ label: string; value: string }> {
    const activity = (this.application as any)?.scientificActivity || {};
    const details: Array<{ label: string; value: string }> = [];

    if (groupKey === 'scientificActivity') {
      if (path === 'awardsGrantsPatents') {
        const group = activity.awardsGrantsPatents || {};
        const scopes = [
          { key: 'isGlobal', label: 'دولية' },
          { key: 'isRegional', label: 'إقليمية' },
          { key: 'isLocal', label: 'محلية' },
        ];
        const kinds = [
          { key: 'award', label: 'جوائز' },
          { key: 'grants', label: 'منح' },
          { key: 'patents', label: 'براءات اختراع' },
        ];
        for (const scope of scopes) {
          for (const kind of kinds) {
            const count = this.flagCount(group?.[scope.key]?.[kind.key]);
            if (count > 0) {
              details.push({
                label: `${kind.label} ${scope.label}`,
                value: String(count),
              });
            }
          }
        }
      } else if (path === 'scientificBodyMembership') {
        const membership = activity.scientificBodyMembership || {};
        this.pushFlagDetail(details, 'هيئة تحرير دولية', membership.isInternational);
        this.pushFlagDetail(details, 'جمعية علمية متخصصة', membership.isSpecial);
        this.pushFlagDetail(details, 'هيئة تحرير محلية', membership.isLocal);
      } else if (path === 'conferenceParticipation') {
        const conf = activity.conferenceParticipation || {};
        this.pushFlagDetail(details, 'حضور مؤتمر دولي بإلقاء بحث', conf.isInternationalConference);
        this.pushFlagDetail(details, 'حضور مؤتمر محلي بإلقاء بحث', conf.isLocalConference);
        this.pushFlagDetail(details, 'مشاركة في تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات', conf.isParticipatingConference);
        this.pushFlagDetail(details, 'معرض فني دولي', conf.isInternationalArtsExhibition);
        this.pushFlagDetail(details, 'معرض فني محلي', conf.isLocalArtsExhibition);
      } else if (path === 'thesisSupervision') {
        const count = this.flagCount(activity.thesisSupervision?.isSupervised);
        if (count > 0) {
          details.push({ label: 'رسائل مشرف عليها', value: String(count) });
        }
      } else if (path === 'communityActivities') {
        const list = Array.isArray(activity.communityActivities)
          ? activity.communityActivities
          : [];
        for (const item of list) {
          const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
            .map((title: any) => String(title || '').trim())
            .filter(Boolean)
            .filter((title: string) => title !== 'مناصب إدارية');
          const count = Number(item?.count);
          const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
          for (const title of titles) {
            details.push({ label: 'نشاط', value: `${title}${suffix}` });
          }
        }
      } else if (
        path === 'publishedWorks_reviewActivities_fundedResearch_bookTranslation' ||
        path === 'publishedWorks_reviewActivities_thesisSupervision'
      ) {
        const scopes = this.countBy(activity.publishedWorks, (work: any) =>
          String(work?.scope || '').trim(),
        );
        this.pushCounts(details, scopes, [
          ['international', 'كتب دولية'],
          ['local', 'كتب محلية'],
          ['chapter', 'فصول كتب'],
          ['review', 'مراجعات'],
        ]);

        const review = activity.reviewActivities || {};
        this.pushFlagDetail(details, 'تحكيم دولي', review.isInternational);
        this.pushFlagDetail(details, 'تحكيم محلي', review.isLocal);
        this.pushFlagDetail(details, 'تحكيم رسائل', review.isThesis);
        this.pushFlagDetail(details, 'تحكيم كتب', review.isBook);
        this.pushFlagDetail(details, 'لجان ترقيات', review.isPromotionCommittee);

        const funded = activity.fundedResearch || {};
        this.pushFlagDetail(details, 'باحث رئيسي في مشروع ممول من الأكاديمية أو تمويل دولي', funded.isMain);
        this.pushFlagDetail(details, 'باحث مشارك في مشروع ممول من الأكاديمية', funded.isParticipant);
        this.pushFlagDetail(details, 'مشارك في مشروع ممول من الجامعة', funded.isUni);
        this.pushFlagDetail(details, 'مركز/معمل بحثي', funded.isCenterOrLab);

        const translations = activity.academicActivities?.bookTranslations;
        if (Array.isArray(translations) && translations.length > 0) {
          details.push({
            label: 'ترجمات كتب',
            value: String(translations.length),
          });
        }
      }
      return details;
    }

    if (groupKey === 'communityActivities') {
      const list = Array.isArray(activity.communityActivities)
        ? activity.communityActivities
        : [];
      if (path === 'communityActivitiesSub') {
        for (const item of list) {
          const titles = (Array.isArray(item?.title) ? item.title : [item?.title])
            .map((title: any) => String(title || '').trim())
            .filter(Boolean)
            .filter((title: string) => title !== 'مناصب إدارية');
          const count = Number(item?.count);
          const suffix = Number.isFinite(count) && count > 1 ? ` ×${count}` : '';
          for (const title of titles) {
            details.push({ label: 'نشاط', value: `${title}${suffix}` });
          }
        }
      } else if (path === 'administrativePositions') {
        for (const item of list) {
          const position = String(item?.administrativePosition || '').trim();
          if (position) details.push({ label: 'منصب', value: position });
        }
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

  /** عدد عنصر من بنود النشاط العلمي (active + count مع دعم البيانات القديمة). */
  private flagCount(flag: any): number {
    if (!flag || flag.active === false) return 0;
    const count = Number(flag.count);
    if (Number.isFinite(count) && count > 0) return count;
    return flag.active === true ? 1 : 0;
  }

  private pushFlagDetail(
    details: Array<{ label: string; value: string }>,
    label: string,
    flag: any,
  ): void {
    const count = this.flagCount(flag);
    if (count > 0) details.push({ label, value: String(count) });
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

  private pushCounts(
    details: Array<{ label: string; value: string }>,
    counts: Map<string, number>,
    mapping: ReadonlyArray<readonly [string, string]>,
  ): void {
    for (const [key, label] of mapping) {
      const count = counts.get(key) ?? 0;
      if (count > 0) details.push({ label, value: String(count) });
    }
  }

  researchScoreControls(): Array<FormGroup> {
    return this.researchScoresForm.controls as Array<FormGroup>;
  }

  /** مجموعة التحكم الخاصة بصف بحث واحد (لربطها بالجدول) —
   *  fallback فاضي بدل undefined: الصف قد يتجاوز المصفوفة لحظيًا
   *  فتجعل الـ[formGroup] تستقبل undefined وتكسر ترندر القسم (أ). */
  researchScoreGroup(index: number): FormGroup {
    return (this.researchScoresForm.at(index) as FormGroup) || this.emptyResearchScoreGroup;
  }

  /** مجموعة فاضية للاستخدام الاحتياطي (تُبنى مرة واحدة). */
  private get emptyResearchScoreGroup(): FormGroup {
    if (!this._emptyResearchScoreGroup) {
      this._emptyResearchScoreGroup = this.fb.group({
        researchScore: this.fb.control<number | null>(null),
        researcherRoleScore: this.fb.control<number | null>(null),
        note: this.fb.control('', Validators.maxLength(this.RESEARCH_NOTE_MAX)),
      });
    }
    return this._emptyResearchScoreGroup;
  }

  private _emptyResearchScoreGroup: FormGroup | null = null;

  researchScoreError(formIndex: number, path: ResearchPath): string {
    const errors = this.researchScoreControls()[formIndex]?.get(path)?.errors;
    if (!errors) return '';
    return errors['max'] || errors['step'] || errors['numeric'] || errors['min'] || '';
  }

  get councilResearchRows(): Array<{ entry: any; formIndex: number }> {
    return this.getCouncilResearch()
      .slice(0, MAX_PAPERS_PER_TABLE)
      .map((entry, index) => ({
        entry,
        formIndex: index,
      }));
  }

  get internationalResearchRows(): Array<{ entry: any; formIndex: number }> {
    const offset = this.councilResearchRows.length;
    return this.getJournals()
      .slice(0, MAX_PAPERS_PER_TABLE)
      .map((entry, index) => ({
        entry,
        formIndex: offset + index,
      }));
  }

  researchValue(formIndex: number, path: ResearchPath): number | null {
    const value = this.researchScoreControls()[formIndex]?.get(path)?.value;
    return value === null || value === undefined || value === '' ? null : Number(value);
  }
  /** عدد الأبحاث الدولية لكل ربع (Q1..Q4) — يُعرض أعلى بند "تصنيف المجلة". */
  get researchCountGrid(): Array<{ label: string; count: number }> {
    const counts = new Map<string, number>();
    for (const entry of this.getJournals()) {
      const q = this.quartileBadge(entry?.quartile);
      if (q) counts.set(q, (counts.get(q) ?? 0) + 1);
    }
    return ['Q1', 'Q2', 'Q3', 'Q4'].map((label) => ({
      label,
      count: counts.get(label) ?? 0,
    }));
  }
  private researchValidator(max: number) {
    return (control: { value: unknown }): Record<string, string> | null => {
      const raw = control.value;
      if (raw === null || raw === undefined || raw === '') return null;
      const value = Number(raw);
      if (!Number.isFinite(value)) return { numeric: 'يُرجى إدخال الدرجات بصيغة رقمية.' };
      if (value < 0) return { min: 'يُرجى إدخال درجة بقيمة غير سالبة.' };
      if (value > max) return { max: `يُرجى ألا تزيد هذه الدرجة عن ${max}.` };
      return null;
    };
  }

  private rebuildResearchScoresForm(mine: any): void {
    const rows = this.researchEntries;
    const evaluation = mine?.evaluation?.evaluation ?? mine?.evaluation ?? mine;
    // أبحاث المجلس من councilApproved، والدولية من researchScores — بنفس ترتيب الصفوف.
    const council = evaluation?.councilApproved || [];
    const international =
      evaluation?.researchScores ||
      mine?.evaluation?.researchScores ||
      mine?.researchScores ||
      [];
    const existing = [...(Array.isArray(council) ? council : []), ...(Array.isArray(international) ? international : [])];
    while (this.researchScoresForm.length > rows.length) {
      this.researchScoresForm.removeAt(this.researchScoresForm.length - 1);
    }
    rows.forEach((row, idx) => {
      const prev = existing.find((r: any) => String(r?.researchId || '') === row.id);
      if (idx < this.researchScoresForm.length) {
        this.researchScoresForm.at(idx)?.patchValue(
          {
            researchScore: prev?.researchScore ?? null,
            researcherRoleScore: prev?.researcherRoleScore ?? null,
            note: prev?.note ?? '',
          },
          { emitEvent: false },
        );
        return;
      }
      this.researchScoresForm.push(
        this.fb.group({
          researchScore: [
            prev?.researchScore ?? null,
            this.researchValidator(this.researchMaxFor(row.fromCouncil)),
          ],
          researcherRoleScore: [
            prev?.researcherRoleScore ?? null,
            this.researchValidator(this.RESEARCH_ROLE_MAX),
          ],
          note: [prev?.note ?? '', [Validators.maxLength(this.RESEARCH_NOTE_MAX)]],
        }),
      );
    });
  }

  onResearchScoreInput(idx: number, path: ResearchPath, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    this.setResearchScoreFromInput(idx, path, input);
  }

  private researchMaxOf(idx: number, path: ResearchPath): number {
    return path === 'researchScore'
      ? this.researchMaxFor(this.researchEntries[idx]?.fromCouncil === true)
      : this.RESEARCH_ROLE_MAX;
  }

  /** يُحدِّث درجتي القسم (أ) المحسوبتين من صفوف الأبحاث بسقفيهما. */
  private syncPublishingScore(): void {
  // أُزيل الاحتساب التلقائي لدرجتي القسم (أ).
  }

  /** أقرب قيمة مسموحة لدرجة دور الباحث من {2, 1, 0.5}. */
  private snapRoleScore(value: number): number {
    let best = ROLE_POINTS[ROLE_POINTS.length - 1];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const allowed of ROLE_POINTS) {
      const dist = Math.abs(allowed - value);
      if (dist < bestDist) {
        bestDist = dist;
        best = allowed;
      }
    }
    return best;
  }

  /* ══════════ بنود القسمين ب وج ══════════ */

  maxFor(path: string, fallback: number): number {
    return this.groups.flatMap((g) => g.criteria).find((c) => c.path === path)?.max ?? fallback;
  }

  private scoreValidator(path: string) {
    return (control: { value: unknown }): Record<string, string> | null => {
      const raw = control.value;
      if (raw === null || raw === undefined || raw === '') return null;

      const max = this.maxFor(path, 0);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        return { numeric: 'يُرجى إدخال الدرجات بصيغة رقمية صحيحة.' };
      }
      if (value < 0) {
        return { min: 'يُرجى إدخال درجة بقيمة غير سالبة.' };
      }
      if (value > max) {
        return { max: `يُرجى ألا تزيد هذه الدرجة عن ${max}.` };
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

  maxOf(groupKey: string, path: string): number {
    const group = this.groups.find((g) => g.key === groupKey);
    const criterion = group?.criteria.find((c) => c.path === path);
    return this.maxFor(path, criterion?.max ?? 0);
  }

  scoreError(groupKey: string, path: string): string {
    const errors = this.form.get(`${groupKey}.${path}`)?.errors;
    if (!errors) return '';
    return errors['max'] || errors['numeric'] || errors['min'] || errors['step'] || '';
  }

  quantityOf(groupKey: string, path: string): number | null {
    return null;
  }

  private toWesternDigits(value: string): string {
    return value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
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
    if (groupKey === PUBLISHING_GROUP) this.syncPublishingScore();
  }

  stepScore(groupKey: string, path: string, delta: number): void {
    if (!this.canEdit) return;
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control) return;
    const max = this.maxOf(groupKey, path);
    const next = Math.min(Math.max((Number(control.value) || 0) + delta, 0), max);
    control.setValue(next);
    control.markAsDirty();
    if (groupKey === PUBLISHING_GROUP) this.syncPublishingScore();
    this.cdr.markForCheck();
  }

  stepResearchScore(index: number, path: ResearchPath, delta: number): void {
    if (!this.canEdit) return;
    const control = this.researchScoreControls()[index]?.get(path);
    if (!control) return;
    let next = Math.min(Math.max((Number(control.value) || 0) + delta, 0), this.researchMaxOf(index, path));
    // درجة دور الباحث تتحرك بين القيم المسموحة {2, 1, 0.5} فقط.
    if (path === 'researcherRoleScore') next = this.snapRoleScore(next);
    control.setValue(next);
    control.markAsDirty();
    this.syncPublishingScore();
    this.cdr.markForCheck();
  }

  private setResearchScoreFromInput(index: number, path: ResearchPath, input: HTMLInputElement, snapRole = false): void {
    const control = this.researchScoreControls()[index]?.get(path);
    if (!control) return;
    const cleaned = this.cleanScoreInput(input);
    if (cleaned === '') {
      control.setValue(null);
      control.markAsDirty();
      this.syncPublishingScore();
      return;
    }
    // ننتظر اكتمال الكسر: لو المستخدم لسه كتب النقطة فقط (مثل «2.»)
    // لا نحدّث القيمة حتى لا يمسح Angular النقطة من الحقل.
    if (cleaned.endsWith('.')) return;
    let value = Number(cleaned);
    if (!Number.isFinite(value)) return;
    if (snapRole && path === 'researcherRoleScore' && !ROLE_POINTS.includes(value)) {
      const snapped = this.snapRoleScore(value);
      this.notificationService.showWarning(
        'درجة دور الباحث يجب أن تكون 2 (وحيد) أو 1 (مراسل) أو 0.5 (مشارك) — تم تصحيحها لأقرب قيمة مسموحة.',
        'تصحيح درجة الدور',
      );
      value = snapped;
      input.value = String(snapped);
    }
    control.setValue(value);
    control.markAsDirty();
    this.syncPublishingScore();
  }

  onResearchBlur(index: number, path: ResearchPath, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    this.clampScoreInput(input, this.researchMaxOf(index, path));
    this.setResearchScoreFromInput(index, path, input, true);
  }

  get hasUnsavedChanges(): boolean {
    return !!this.form?.dirty || !!this.notesForm?.dirty || !!this.researchScoresForm?.dirty;
  }

  dismissBanner(): void {
    this.actionBanner = null;
  }

  groupTotal(group: HumanEvaluationGroup): number {
    const total = group.criteria.reduce(
      (sum, c) => sum + (this.scoreOf(group.key, c.path) ?? 0),
      0,
    );
    // تقريب لخانتين عشريتين لتجنّب أخطاء الفاصلة العائمة مع الأرقام العشرية.
    return Math.round(total * 100) / 100;
  }

  get bGroup(): HumanEvaluationGroup {
    return this.groups.find((g) => g.key === 'scientificActivity') as HumanEvaluationGroup;
  }

  /* ══════════ إجماليات الأقسام والسقوف ══════════ */

  /** مجموع صفوف المجلس الخام (بلا دور باحث). */
  get sectionA1Raw(): number {
    const total = this.researchEntries.reduce(
      (sum, entry, index) =>
        entry.fromCouncil
          ? sum + (this.researchValue(index, 'researchScore') ?? 0)
          : sum,
      0,
    );
    return Math.round(total * 100) / 100;
  }

  /** مجموع صفوف الأبحاث الدولية الخام (درجة البحث + درجة الدور). */
  get sectionA2Raw(): number {
    const total = this.researchEntries.reduce(
      (sum, entry, index) =>
        entry.fromCouncil
          ? sum
          : sum +
            (this.researchValue(index, 'researchScore') ?? 0) +
            (this.researchValue(index, 'researcherRoleScore') ?? 0),
      0,
    );
    return Math.round(total * 100) / 100;
  }

  get sectionA1Total(): number {
    return Math.min(COUNCIL_CAP, this.sectionA1Raw);
  }

  get sectionA2Total(): number {
    return Math.min(INTERNATIONAL_CAP, this.sectionA2Raw);
  }

  get sectionARaw(): number {
    return Math.round((this.sectionA1Raw + this.sectionA2Raw) * 100) / 100;
  }

  get sectionATotal(): number {
    return Math.min(
      PUBLISHING_CAP,
      Math.round((this.sectionA1Total + this.sectionA2Total) * 100) / 100,
    );
  }

  get sectionACapped(): boolean {
    return this.sectionA1Raw > COUNCIL_CAP || this.sectionA2Raw > INTERNATIONAL_CAP;
  }

  get sectionBTotal(): number {
    return Math.min(40, this.groupTotalByKey('scientificActivity'));
  }

  get sectionBCapped(): boolean {
    return this.groupTotalByKey('scientificActivity') > 40;
  }

  groupTotalByKey(key: string): number {
    const group = this.groups.find((g) => g.key === key);
    return group ? this.groupTotal(group) : 0;
  }

  get draftTotal(): number {
    const total = this.sectionATotal + this.sectionBTotal;
    return Math.min(100, Math.round(total * 100) / 100);
  }

  get totalCapped(): boolean {
    return this.sectionATotal + this.sectionBTotal > 100;
  }

  /* ══════════ التقدم والاكتمال ══════════ */

  /** هل قيمة البند فارغة؟ (لتظليل الحقول التي تحتاج إدخالًا) */
  isScoreMissing(groupKey: string, path: string): boolean {
    if (groupKey === PUBLISHING_GROUP) return false;
    return this.scoreOf(groupKey, path) === null;
  }

  isResearchScoreMissing(formIndex: number, path: ResearchPath): boolean {
    return this.researchValue(formIndex, path) === null;
  }

  /** كل البنود المطلوبة: بنود ج + درجة البحث لكل بحث + درجة الدور للأبحاث الدولية فقط. */
  get criteriaCount(): number {
    const researchCriteria = this.researchEntries.reduce(
      (n, entry) => n + (entry.fromCouncil ? 1 : 2),
      0,
    );
    return (
      this.groups
        .filter((g) => g.key !== PUBLISHING_GROUP)
        .reduce((n, g) => n + g.criteria.length, 0) + researchCriteria
    );
  }

  get filledCount(): number {
    let count = 0;
    for (const group of this.groups) {
      if (group.key === PUBLISHING_GROUP) continue;
      for (const criterion of group.criteria) {
        if (this.scoreOf(group.key, criterion.path) !== null) count++;
      }
    }
    this.researchEntries.forEach((entry, index) => {
      if (this.researchValue(index, 'researchScore') !== null) count++;
      if (!entry.fromCouncil && this.researchValue(index, 'researcherRoleScore') !== null) count++;
    });
    return count;
  }

  get needsInputCount(): number {
    return this.criteriaCount - this.filledCount;
  }

  get progressPercent(): number {
    return this.criteriaCount ? Math.round((this.filledCount / this.criteriaCount) * 100) : 0;
  }

  /* ══════════ الصلاحيات وحالة المحكّم ══════════ */

  get hasEvaluation(): boolean {
    return !!this.myEvaluationId;
  }

  get canEdit(): boolean {
    if (!this.canEditDuringJudging) return false;
    return !this.hasEvaluation || this.editableJudgmentStatuses.includes(this.judgmentStatus ?? '');
  }

  get myJudgeProgress(): string {
    const judgeId = String(this.authService.getCurrentUser()?.id || '');
    const mine = (this.application?.judgeProgress || []).find((p: HumanJudgeProgress) => {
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

  /* ══════════ عرض بيانات الطلب ══════════ */

  getJournals(): HumanJournalEntry[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getCouncilResearch(): HumanJournalEntry[] {
    return ((this.application as any)?.councilApprovedResearch || []) as HumanJournalEntry[];
  }

  /** ملصق دور الباحث في القطاع الإنساني (وحيد/مراسل/مشارك) */
  researcherRoleLabel(role: string | null | undefined): string {
    if (!role) return '—';
    const labels: Record<string, string> = {
      'وحيد': 'الباحث الوحيد',
      'مراسل': 'الباحث المراسل',
      'مشارك': 'مشارك',
    };
    return labels[role] ?? role;
  }

  /** متخصصة / غير متخصصة */
  specializedLabel(entry: { isSpecialized?: boolean | null }): string {
    if (entry?.isSpecialized === true) return 'متخصصة';
    if (entry?.isSpecialized === false) return 'غير متخصصة';
    return 'غير محدد';
  }

  /** شارة ربع النشر (q1 → Q1) */
  quartileBadge(quartile: string | null | undefined): string {
    if (!quartile) return '';
    return String(quartile).toUpperCase();
  }

  /** شريحة تقييم المجلس (7 / 5-6 / 3-4 / 1-2) */
  councilBandLabel(band: string | null | undefined): string {
    return band ? `تقييم ${band}` : '—';
  }

  /**
   * ملخص المناصب الإدارية — يُبنى من الأنشطة المجتمعية التي لها منصب إداري.
   * الباك يحذف scientificActivity.administrativePositions ويمتصّها داخل communityActivities.
   */
  get administrativePositions(): { title: string }[] {
    const activities = (this.application as any)?.scientificActivity?.communityActivities;
    if (!Array.isArray(activities)) return [];
    return activities
      .filter((a: any) => String(a?.administrativePosition || '').trim())
      .map((a: any) => {
        const titles = Array.isArray(a?.title) ? a.title : [a?.title];
        const activityTitle = titles
          .map((t: any) => String(t || '').trim())
          .filter(Boolean)
          .join('، ');
        const position = String(a?.administrativePosition || '').trim();
        return { title: activityTitle ? `${activityTitle} — ${position}` : position };
      });
  }

  formatDate(value?: string | null, fallback = '-'): string {
    if (!value) return fallback;
    const date = new Date(value);
    if (isNaN(date.getTime())) return fallback;
    return date.toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  judgeName(): string {
    const me: any = this.authService.getCurrentUser();
    return me?.fullName || me?.name || '—';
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

  /* ══════════ تحميل تقييمي المحفوظ ══════════ */

  private applyMyEvaluation(payload: any): void {
    const evaluation = payload?.evaluation ?? payload ?? null;
    if (!evaluation?._id) {
      this.myEvaluationId = null;
      this.judgmentStatus = null;
      this.mySavedFinalScore = null;
      return;
    }

    this.myEvaluationId = evaluation._id;
    this.judgmentStatus = evaluation.statusOfJudgment ?? 'قيد المراجعة';
    const savedScore = evaluation.myFinalScore ?? evaluation.evaluation?.finalScore ?? null;
    this.mySavedFinalScore = typeof savedScore === 'number' ? savedScore : null;

    const scores = evaluation.evaluation || {};


    for (const g of this.groups) {
      for (const c of g.criteria) {
        // بندا النشر العلمي رقمان مباشران في المستوى الأعلى،
        // وباقي المجموعات تُخزَّن كائنات تحت مفتاحها كما تستقبلها الخلفية
        const value =
          g.key === PUBLISHING_GROUP
            ? ((scores as any)[c.path] ?? null)
            : (((scores as any)[g.key] || {})[c.path] ?? null);
        this.form.get(`${g.key}.${c.path}`)?.setValue(typeof value === 'number' ? value : null);
      }
    }

    const notes = (scores as any).notes;
    if (notes && typeof notes === 'object') {
      this.noteTargets.forEach((target, index) => {
        const text = notes[this.noteKeyOf(target.groupKey, target.path)];
        if (typeof text === 'string') {
          this.notesForm.get(`n${index}`)?.setValue(text, { emitEvent: false });
        }
      });
    }

    // التقييم المحفوظ (مسودة أو مُقدَّم) لا يُعدّ تغييرات غير محفوظة،
    // حتى لا تظهر رسالة التحذير عند الرجوع للطلب.
    this.form.markAsPristine();
    this.notesForm.markAsPristine();
    this.researchScoresForm.markAsPristine();
  }

  /* ══════════ الحفظ والتقديم ══════════ */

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

    if (this.form.invalid || this.researchScoresForm.invalid || this.notesForm.invalid) {
      this.form.markAllAsTouched();
      this.researchScoresForm.markAllAsTouched();
      this.notesForm.markAllAsTouched();
      this.notificationService.showWarning(
        'في قيم خارج النطاق المسموح أو ملاحظات أطول من الحد — يرجى مراجعة الحقول المميزة.',
        'التقييم غير صالح',
      );
      this.cdr.markForCheck();
      return;
    }

    if (!this.hasAnyScore()) {
      this.notificationService.showWarning(
        'يُرجى إدخال درجة واحدة على الأقل قبل حفظ التقييم.',
        'التقييم فارغ',
      );
      this.cdr.markForCheck();
      return;
    }

    if (mode === 'submit') {
      const missing = this.missingForSubmit();
      if (missing.length > 0) {
        this.notificationService.showWarning(
          `يُرجى إكمال الحقول المطلوبة قبل تقديم التقييم: ${missing.slice(0, 3).join('، ')}${missing.length > 3 ? '…' : ''}`,
          'التقييم غير مكتمل',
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
        }),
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
              'تم بنجاح',
            );
          }

          // بعد نجاح الحفظ/التقديم لا يوجد ما يستدعي تحذير الرجوع.
          this.form.markAsPristine();
          this.notesForm.markAsPristine();
          this.researchScoresForm.markAsPristine();

          if (after) {
            after();
            return;
          }

          this.router.navigateByUrl(humanEvaluationRoute('judge', applicationId));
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

  /**
   * أي درجة مدخلة فعلًا؟ (بند أو بحث أو دور باحث) — نفس شرط الباك:
   * الحفظ من غير أي درجة يُرفض هناك، فبنمنعه هنا برسالة واضحة بدل خطأ عام.
   * صفوف بملاحظة فقط لا تُحتسب.
   */
  private hasAnyScore(): boolean {
    for (const g of this.groups) {
      if (g.key === PUBLISHING_GROUP) {
        for (const c of g.criteria) {
          if (this.scoreOf(g.key, c.path) !== null) return true;
        }
        continue;
      }
      for (const c of g.criteria) {
        if (this.scoreOf(g.key, c.path) !== null) return true;
      }
    }
    return this.researchScoresForm.controls.some((ctrl) => {
      const val = ctrl.value as {
        researchScore?: number | string | null;
        researcherRoleScore?: number | string | null;
      };
      const has = (v: unknown) => v !== null && v !== undefined && v !== '';
      return has(val?.researchScore) || has(val?.researcherRoleScore);
    });
  }

  /** الحقول المطلوبة قبل «تقديم التقييم» (المسودة لا تتطلب شيئًا). */
  private missingForSubmit(): string[] {
    const missing: string[] = [];

    for (const group of this.groups) {
      if (group.key === PUBLISHING_GROUP) continue;
      for (const criterion of group.criteria) {
        if (this.scoreOf(group.key, criterion.path) === null) {
          missing.push(criterion.label);
        }
      }
    }

    this.researchEntries.forEach((entry, index) => {
      if (this.researchValue(index, 'researchScore') === null) {
        missing.push(`درجة البحث رقم ${index + 1}`);
      }
      // درجة الدور مطلوبة للأبحاث الدولية فقط (أبحاث المجلس بلا دور للباحث).
      if (!entry.fromCouncil && this.researchValue(index, 'researcherRoleScore') === null) {
        missing.push(`درجة دور الباحث للبحث رقم ${index + 1}`);
      }
    });

    return missing;
  }

  private buildPayload(): HumanEvaluationInput {
    const out: Record<string, unknown> = {};

    for (const g of this.groups) {
      // درجتا النشر العلمي الدولي تُرسلان رقمين مباشرين في المستوى الأعلى
      if (g.key === PUBLISHING_GROUP) {
        for (const c of g.criteria) {
          const value = this.scoreOf(g.key, c.path);
          if (value !== null) out[c.path] = value;
        }
        continue;
      }

      const bucket: Record<string, number> = {};
      for (const c of g.criteria) {
        const value = this.scoreOf(g.key, c.path);
        if (value !== null) bucket[c.path] = value;
      }
      if (Object.keys(bucket).length === 0) continue;

      out[g.key] = bucket;
    }

    // أبحاث المجلس تُرسل في councilApproved، والأبحاث الدولية في researchScores.
    const councilApproved: Array<Record<string, unknown>> = [];
    const researchScores: Array<Record<string, unknown>> = [];
    this.researchScoresForm.controls.forEach((ctrl, idx) => {
      const val = (ctrl as FormGroup).value as {
        researchScore: number | null;
        researcherRoleScore: number | null;
        note?: string | null;
      };
      const entry = this.researchEntries[idx];
      const researchId = entry?.id || '';
      if (!researchId) return;
      const row: Record<string, unknown> = { researchId };
      if (val.researchScore !== null && val.researchScore !== undefined) {
        row['researchScore'] = val.researchScore;
      }
      if (
        !entry?.fromCouncil &&
        val.researcherRoleScore !== null &&
        val.researcherRoleScore !== undefined
      ) {
        row['researcherRoleScore'] = val.researcherRoleScore;
      }
      const note = String(val.note || '').trim();
      if (note) row['note'] = note;
      // الصف يُرسل لو فيه درجة أو درجة دور أو ملاحظة — ملاحظة من غير
      // درجة تُحفظ وتظهر في الـPDF، وما عدا كده الصف فاضي فلا يُرسل.
      if (
        row['researchScore'] === undefined &&
        row['researcherRoleScore'] === undefined &&
        !note
      ) {
        return;
      }
      if (entry?.fromCouncil) councilApproved.push(row);
      else researchScores.push(row);
    });
    // تُرسل دائمًا (حتى وهي فارغة) حتى تُمسح الدرجات القديمة عند إزالة كل الدرجات.
    out['councilApproved'] = councilApproved;
    out['researchScores'] = researchScores;

    const notes: Record<string, string> = {};
    this.noteTargets.forEach((target, index) => {
      const text = String(this.notesForm?.get(`n${index}`)?.value || '').trim();
      if (text) notes[this.noteKeyOf(target.groupKey, target.path)] = text;
    });
    if (Object.keys(notes).length > 0) out['notes'] = notes;

    // التخزين القانوني هو councilApproved + researchScores أعلاه،
    // فلا نرسل مصفوفة متوازية تُهمَل.
    return out as HumanEvaluationInput;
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
    request: Observable<HumanEncouragingApplication>,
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
          const statusCode = Number((err as { status?: number })?.status || 0);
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

  /* ══════════ تنقّل ══════════ */

  async goBack(): Promise<void> {
    const id = this.applicationId;
    const listUrl = humanDetailsRoute('judge', id || '');
    if (this.hasUnsavedChanges) {
      const confirmed = await this.confirmationService.confirm(
        'لديكم تغييرات غير محفوظة. هل ترغبون في الرجوع إلى الطلب دون حفظها؟',
        { title: 'الرجوع إلى الطلب', confirmText: 'رجوع دون حفظ', cancelText: 'إلغاء', tone: 'danger' },
      );
      if (!confirmed) return;
    }
    await this.router.navigateByUrl(id ? listUrl : '/judge/encouraging-human-applications');
  }

  reload(): void {
    const id = this.applicationId;
    if (!id) return;
    this.load(id);
  }

  trackByResearchRow(_index: number, row: { formIndex: number }): number {
    return row.formIndex;
  }

  /* ══════════ مرفقات الطلب (للمحكّم) ══════════ */

  attachmentsOpen = false;
  fileLoadingUrl: string | null = null;

  private static readonly ATTACHMENT_TYPE_LABELS: Record<string, string> = {
    communityActivities: 'نشاط مجتمعي',
    administrativePositions: 'منصب إداري',
    academicActivities: 'أنشطة أكاديمية',
    publishedWorks: 'مؤلف علمي',
    bookTranslations: 'ترجمة كتاب',
    scientificActivity: 'نشاط علمي',
    thesisSupervision: 'إشراف رسائل',
    awardsGrantsPatents: 'جوائز ومنح وبراءات',
    scientificBodyMembership: 'عضوية هيئة علمية',
    conferenceParticipation: 'مشاركة مؤتمر',
    reviewActivities: 'تحكيم علمي',
    fundedResearch: 'بحث ممول',
  };

  getAttachments(): Array<{ name: string; url: string; type: string }> {
    const raw = (this.application as unknown as { attachments?: unknown })?.attachments;
    if (!Array.isArray(raw)) return [];

    return raw
      .filter((att: any) => att && (att.url || att.fileName))
      .map((att: any) => ({
        name: String(att.fileName || att.displayName || att.originalName || 'ملف'),
        url: String(att.url || ''),
        type:
          HumanEncouragingEvaluationComponent.ATTACHMENT_TYPE_LABELS[
            String(att.itemType || '')
          ] ||
          String(att.label || att.category || 'مرفق'),
      }));
  }

  toggleAttachments(): void {
    this.attachmentsOpen = !this.attachmentsOpen;
  }

  trackByFile(index: number, file: { url: string }): string {
    return file.url || String(index);
  }

  isImageFile(url: string): boolean {
    return /\.(jpe?g|png|gif|webp)$/i.test(String(url || '').split('?')[0]);
  }

  isFileLoading(url: string): boolean {
    return this.fileLoadingUrl === url;
  }

  /** فتح مرفق محفوظ في نافذة المعاينة المشتركة. */
  viewFile(url: string, name: string): void {
    if (!url || this.fileLoadingUrl) return;

    this.fileLoadingUrl = url;
    this.cdr.markForCheck();

    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.fileLoadingUrl = null;
          this.previewService.open(blob, name);
          this.cdr.markForCheck();
        },
        error: async (err) => {
          this.fileLoadingUrl = null;
          const message = await this.fileService.parseBlobError(err);
          this.notificationService.showError(message, 'تعذّر فتح المرفق');
          this.cdr.markForCheck();
        },
      });
  }
}