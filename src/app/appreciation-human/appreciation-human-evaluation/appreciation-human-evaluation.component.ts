import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  FormBuilder,
  FormArray,
  FormGroup,
} from '@angular/forms';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, takeUntil } from 'rxjs/operators';

import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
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
  HumanAppreciationApplication,
  HumanAttachment,
  HumanEvaluationGroup,
  HumanEvaluationInput,
  HumanJournalEntry,
  HumanJudgeProgress,
  HumanResearchAuthor,
  HumanScoreDetail,
  HumanSuggestedGrades,
  HUMAN_EVALUATION_GROUPS,
  HUMAN_RESEARCH_DETAIL,
  HUMAN_STATUS_LABELS,
  HumanAppreciationStatus,
} from '../models/appreciation-human.models';
import {
  ResearchEvaluationRow,
  ResearchEvaluationMode,
} from '../../core/award-form/research-evaluation-rows.component';
import { humanEvaluationRoute } from '../utils/appreciation-human-routes';
import {
  COUNCIL_RESEARCH_SECTION_TITLE,
  INTERNATIONAL_RESEARCH_SECTION_TITLE,
  EVALUATION_STEP_TITLES,
} from '../../core/constants/evaluation-form.config';

type ActionBannerTone = 'info' | 'neutral';

const JOURNAL_ROLE_LABELS: Record<string, string> = {
  'باحث اول': 'الباحث الأول',
  'باحث مراسل': 'الباحث المراسل',
  'غير ذلك': 'مشارك',
};

const WOS_QUARTILE_LABELS: Record<string, string> = {
  Q1: 'الربع الأول (Q1)',
  Q2: 'الربع الثاني (Q2)',
  Q3: 'الربع الثالث (Q3)',
  Q4: 'الربع الرابع (Q4)',
  OTHER: 'أخرى',
};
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
  isParticipatingConference: 'مشاركة بمؤتمر',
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
  selector: 'app-appreciation-human-evaluation',
  templateUrl: './appreciation-human-evaluation.component.html',
  styleUrls: ['./appreciation-human-evaluation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationEvaluationComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  private readonly authService = inject(AuthService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  applicationId: string | null = null;
  application: HumanAppreciationApplication | null = null;
  myEvaluationId: string | null = null;

  loading = true;
  saving = false;
  error: string | null = null;

  currentStep = 1;

  readonly councilResearchSectionTitle = COUNCIL_RESEARCH_SECTION_TITLE;
  readonly internationalResearchSectionTitle = INTERNATIONAL_RESEARCH_SECTION_TITLE;
  readonly stepScientificActivityTitle = EVALUATION_STEP_TITLES.scientificActivity;
  readonly stepInternationalResearchTitle = EVALUATION_STEP_TITLES.internationalResearch;

  readonly STEPS = [
    { num: 1, label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { num: 2, label: 'أ- النشر العلمي الدولي (45)', icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'ب- التقييم العلمي للبحوث الدولية (15)', icon: 'fa-solid fa-chart-line' },
    { num: 4, label: 'ج- النشاط العلمي والمجتمعي (40)', icon: 'fa-solid fa-flask' },
    { num: 5, label: 'المراجعة والحفظ', icon: 'fa-solid fa-clipboard-check' },
  ];

  groups: HumanEvaluationGroup[] = HUMAN_EVALUATION_GROUPS.map((g) => ({
    ...g,
    title: this.groupTitle(g.key, g.title),
    maxTotal: this.groupMaxTotal(g.key, g.maxTotal),
    criteria: g.criteria.map((c) => ({ ...c })),
  }));

  private groupTitle(key: string, fallback: string): string {
    // العناوين تُقرأ من ثابت الجائزة نفسه (مطابق لـ scoringConfig في الباك)
    void key;
    return fallback;
  }

  private groupMaxTotal(key: string, fallback: number): number {
    // السقوف تُقرأ من ثابت الجائزة نفسه (مطابق لـ scoringConfig في الباك)
    void key;
    return fallback;
  }
  private readonly detailByKey = new Map<string, HumanScoreDetail>();

  quartileBreakdown: Record<string, number> | null = null;

  actionBanner: { tone: ActionBannerTone; title: string; message: string } | null = null;

  judgmentStatus: string | null = null;
  readonly editableJudgmentStatuses = ['قيد المراجعة'];

  attachmentsOpen = false;

  journalsExpanded = false;
  private journalsAutoSet = false;

  readonly activityFilesGroupKey = 'scientificActivity';

  form!: FormGroup;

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
      grades: this.service.getSuggestedGrades(id).pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: ({ app, mine, grades }) => {
          this.application = app;
          this.applyGrades(grades);
          this.buildForm();
          this.rebuildResearchScoresForm(mine);
          this.applyMyEvaluation(mine);
          this.loadResearchEvaluations();
          this.initJournalsExpanded();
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

  private applyGrades(grades: HumanSuggestedGrades | null): void {
    this.detailByKey.clear();
    this.quartileBreakdown = null;
    const details = grades?.scoreDetails ?? [];
    if (!details.length) return;

    const byKey = new Map<string, HumanScoreDetail>();
    for (const detail of details) {
      if (detail.key) byKey.set(detail.key, detail);
    }

    for (const group of this.groups) {
      for (const criterion of group.criteria) {
        const detail = byKey.get(`${group.key}.${criterion.path}`) ?? byKey.get(criterion.path);
        if (!detail) continue;
        this.detailByKey.set(`${group.key}.${criterion.path}`, detail);
        if (detail.label) criterion.label = detail.label;
        if (detail.hint) criterion.hint = detail.hint;
        if (typeof detail.max === 'number') criterion.max = detail.max;
        if (detail.breakdown) this.quartileBreakdown = detail.breakdown;
      }
      const total = byKey.get(`${group.key}.total`);
      if (total && typeof total.max === 'number') group.maxTotal = total.max;
    }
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
  }

  /* ── درجات كل بحث (researchScores) — مطابق للباك ── */

  researchScoresForm: FormArray = this.fb.array([]);

  get researchEntries(): Array<{
    id: string;
    title: string;
    fromCouncil: boolean;
  }> {
    const app = this.application as any;
    const rows: Array<{ id: string; title: string; fromCouncil: boolean }> = [];
    (app?.councilApprovedResearch || []).forEach((e: any) =>
      rows.push({
        id: String(e?._id || ''),
        title: e?.researchTitle || e?.journalTitle || 'بحث مجلس',
        fromCouncil: true,
      }),
    );
    (app?.internationalResearchEvaluation || []).forEach((e: any) =>
      rows.push({
        id: String(e?._id || ''),
        title: e?.researchTitle || e?.journalTitle || 'بحث دولي',
        fromCouncil: false,
      }),
    );
    return rows;
  }

  get RESEARCH_SCORE_MAX(): number {
    return HUMAN_RESEARCH_DETAIL.maxResearchScore;
  }

  get RESEARCH_ROLE_MAX(): number {
    return HUMAN_RESEARCH_DETAIL.maxRoleScore;
  }

  researchScoreControls(): Array<FormGroup> {
    return this.researchScoresForm.controls as Array<FormGroup>;
  }

  private rebuildResearchScoresForm(mine: any): void {
    const rows = this.researchEntries;
    const existing =
      (mine?.evaluation ?? mine)?.researchScores || mine?.researchScores || [];
    while (this.researchScoresForm.length > rows.length) {
      this.researchScoresForm.removeAt(this.researchScoresForm.length - 1);
    }
    rows.forEach((row, idx) => {
      if (idx < this.researchScoresForm.length) return;
      const prev = existing.find(
        (r: any) => String(r?.researchId || '') === row.id,
      );
      this.researchScoresForm.push(
        this.fb.group({
          researchScore: [prev?.researchScore ?? null],
          researcherRoleScore: [prev?.researcherRoleScore ?? null],
        }),
      );
    });
  }

  onResearchScoreInput(idx: number, path: 'researchScore' | 'researcherRoleScore', event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const control = this.researchScoreControls()[idx]?.get(path);
    if (!input || !control) return;
    if (input.value === '') {
      control.setValue(null);
      return;
    }
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    const max = path === 'researchScore' ? this.RESEARCH_SCORE_MAX : this.RESEARCH_ROLE_MAX;
    const clamped = Math.min(Math.max(value, 0), max);
    if (clamped !== value) {
      control.setValue(clamped);
      input.value = String(clamped);
    }
  }

  maxFor(path: string, fallback: number): number {
    return this.groups.flatMap((g) => g.criteria).find((c) => c.path === path)?.max ?? fallback;
  }

  hintFor(path: string, fallback: string): string {
    void path;
    return fallback;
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

  criterionHint(path: string, fallback: string): string {
    return this.hintFor(path, fallback);
  }

  scoreError(groupKey: string, path: string): string {
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control?.errors) return '';
    for (const errorKey of Object.keys(control.errors)) {
      if (errorKey === 'max') return control.errors[errorKey];
      if (errorKey === 'numeric') return control.errors[errorKey];
      if (errorKey === 'min') return control.errors[errorKey];
    }
    return '';
  }

  suggestedOf(groupKey: string, path: string): number | null {
    const value = this.detailByKey.get(`${groupKey}.${path}`)?.suggested;
    return typeof value === 'number' ? value : null;
  }

  quantityOf(groupKey: string, path: string): number | null {
    // لا يوجد قسم scipScore في جوائز القطاع الإنساني (النشر يُحتسب ضمن قسم أ)
    const value = this.detailByKey.get(`${groupKey}.${path}`)?.quantity;
    return typeof value === 'number' ? value : null;
  }

  get suggestedCount(): number {
    return this.groups.reduce(
      (n, g) => n + g.criteria.filter((c) => this.suggestedOf(g.key, c.path) !== null).length,
      0
    );
  }

  useSuggestion(groupKey: string, path: string): void {
    const value = this.suggestedOf(groupKey, path);
    if (value === null || !this.canEdit) return;
    const clamped = Math.min(Math.max(value, 0), this.maxOf(groupKey, path));
    this.form.get(`${groupKey}.${path}`)?.setValue(clamped);
    this.form.get(`${groupKey}.${path}`)?.markAsDirty();
  }

  applyAllSuggestions(): void {
    if (!this.canEdit) return;
    for (const group of this.groups) {
      for (const criterion of group.criteria) {
        if (this.suggestedOf(group.key, criterion.path) !== null) {
          this.useSuggestion(group.key, criterion.path);
        }
      }
    }
  }

  onScoreInput(groupKey: string, path: string, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const control = this.form.get(`${groupKey}.${path}`);
    if (!input || !control) return;
    if (input.value === '') {
      control.setValue(null);
      return;
    }
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    const clamped = Math.min(Math.max(value, 0), this.maxOf(groupKey, path));
    if (clamped !== value) {
      control.setValue(clamped);
      input.value = String(clamped);
    }
  }

  dismissBanner(): void {
    this.actionBanner = null;
  }

  groupTotal(group: HumanEvaluationGroup): number {
    return group.criteria.reduce((sum, c) => sum + (this.scoreOf(group.key, c.path) ?? 0), 0);
  }

  get draftTotal(): number {
    return this.groups.reduce((sum, g) => sum + this.groupTotal(g), 0);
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
      return 'يجب بدء التحكيم أولًا من صفحة تفاصيل الطلب قبل تقدير الدرجات.';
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

  toggleJournals(): void {
    this.journalsExpanded = !this.journalsExpanded;
  }

  private initJournalsExpanded(): void {
    if (this.journalsAutoSet) return;
    this.journalsExpanded = this.getJournals().length < 4;
    this.journalsAutoSet = true;
  }

  attachmentPrimary(file: HumanAttachment): string {
    return file.originalName || file.category || 'ملف';
  }

  attachmentSecondary(file: HumanAttachment): string {
    if (file.kind === 'research') {
      const label = `بحث ${(file.entryIndex ?? 0) + 1}`;
      return file.researchTitle ? `${label} — ${file.researchTitle}` : label;
    }
    const typeLabel = ITEM_TYPE_LABELS[file.itemType || ''] || file.category || '';
    return typeLabel;
  }

  authorName(author: HumanResearchAuthor | string): string {
    if (typeof author === 'string') return author || '—';
    return author.nameAr || author.nameEn || author.email || '—';
  }

  authorMeta(author: HumanResearchAuthor | string): string {
    if (typeof author === 'string') return '';
    const parts = [author.college, author.department, author.job, author.academicDegree]
      .filter((part): part is string => !!part && String(part).trim().length > 0);
    return parts.join(' — ');
  }

  getJournals(): HumanJournalEntry[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getCouncilResearch(): HumanJournalEntry[] {
    return ((this.application as any)?.councilApprovedResearch ||
      []) as HumanJournalEntry[];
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

  /** مرفقات مدخل من الـ record الخاص بالمدخل نفسه (يشتغل لقائتي المجلس والدولية) */
  entryFiles(entry: HumanJournalEntry | null): Array<{ key: string; url: string }> {
    const att = entry?.attachments as Record<string, string> | undefined;
    if (!att || typeof att !== 'object') return [];
    return Object.entries(att)
      .filter(([, url]) => !!url)
      .map(([key, url]) => ({ key, url: String(url) }));
  }

  trackByEntryFile(_index: number, file: { url: string }): string {
    return file.url || String(_index);
  }

  /** قائمة المؤلفين موحّدة النوع (للقالب) */
  authorsOf(entry: HumanJournalEntry | null): Array<HumanResearchAuthor | string> {
    return (entry?.researchAuthors || []) as Array<HumanResearchAuthor | string>;
  }

  journalFiles(index: number): HumanAttachment[] {
    return this.getAttachments().filter(
      (file) => file.kind === 'research' && file.entryIndex === index
    );
  }

  getItemAttachments(): HumanAttachment[] {
    return this.getAttachments().filter((file) => file.kind === 'item');
  }

  groupHasJournals(groupKey: string): boolean {
    return groupKey === 'internationalResearchEvaluationScore';
  }

  /* ══════════ جدول موحّد: الأنشطة + مرفقاتها ══════════ */

  get activitiesWithAttachments(): Array<{
    label: string;
    active: boolean;
    count: number | null;
    key: string;
    path: string;
    attachments: HumanAttachment[];
  }> {
    const all = this.activeActivities;
    const typeOf = (f: HumanAttachment) => (f.itemType || f.category || '').trim();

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
        attachments: [] as HumanAttachment[],
      };
    });

    // طابور ملفات لكل itemType بنفس ترتيب الـ backend
    const queues = new Map<string, HumanAttachment[]>();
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

  journalRoleLabel(role: string | null | undefined): string {
    if (!role) return '—';
    return JOURNAL_ROLE_LABELS[role] ?? role;
  }

  wosQuartileLabel(quartile: string | null | undefined): string {
    if (!quartile) return '—';
    const key = String(quartile).toUpperCase();
    return WOS_QUARTILE_LABELS[key] ?? quartile;
  }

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
    this.savedResearchEvaluations =
      (scores as any).researchEvaluations || (evaluation as any).researchEvaluations || [];
    for (const g of this.groups) {
      for (const c of g.criteria) {
        // councilApprovedResearchScore رقم مباشر في المستوى الأعلى،
        // وباقي المجموعات تُخزَّن كائنات تحت مفتاحها كما تستقبلها الخلفية
        const raw = (scores as any)[g.key];
        const value =
          typeof raw === 'number'
            ? (c.path === g.key ? raw : null)
            : ((raw || {})[c.path] ?? null);
        this.form.get(`${g.key}.${c.path}`)?.setValue(
          typeof value === 'number' ? value : null
        );
      }
    }
  }

  groupsForStep(step: number): HumanEvaluationGroup[] {
    if (step === 2) {
      return this.groups.filter(
        (g) =>
          g.key === 'councilApprovedResearchScore' ||
          g.key === 'internationalResearchEvaluationScore',
      );
    }
    if (step === 3) {
      return this.groups.filter((g) => g.key === 'scipScore');
    }
    // النشاط العلمي (+ الأنشطة الإدارية والمجتمعية في التقديرية)
    if (step === 4) {
      return this.groups.filter(
        (g) => g.key === 'scientificActivity' || g.key === 'communityActivities',
      );
    }
    return [];
  }

  goToStep(step: number): void {
    if (step < 1 || step > this.STEPS.length || step === this.currentStep) {
      return;
    }

    if (step > this.currentStep) {
      for (let s = this.currentStep; s < step; s++) {
        if (!this.validateStep(s)) {
          this.currentStep = s;
          this.focusFirstInvalidInStep(s);
          this.scrollToTop();
          this.cdr.markForCheck();
          return;
        }
      }
    }

    this.currentStep = step;
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  nextStep(): void {
    if (this.currentStep < this.STEPS.length) {
      this.goToStep(this.currentStep + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep > 1) {
      this.goToStep(this.currentStep - 1);
    }
  }

  private firstInvalidStep(): number | null {
    for (const step of [2, 3, 4]) {
      if (!this.validateStep(step)) return step;
    }
    return null;
  }

  private validateStep(step: number): boolean {
    const groups = this.groupsForStep(step);
    if (!groups.length) return true;

    let valid = true;
    for (const group of groups) {
      const control = this.form.get(group.key);
      if (!control) continue;
      control.markAllAsTouched();
      if (control.invalid) valid = false;
    }
    return valid;
  }

  private focusFirstInvalidInStep(step: number): void {
    const groups = this.groupsForStep(step);
    for (const group of groups) {
      for (const criterion of group.criteria) {
        const control = this.form.get(`${group.key}.${criterion.path}`);
        if (!control?.invalid) continue;
        const selector = `[formcontrolname="${criterion.path}"]`;
        const container = document.querySelector(
          `[data-eval-group="${group.key}"]`
        );
        const input = container?.querySelector<HTMLElement>(selector);
        input?.focus();
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  submit(): void {
    if (!this.applicationId || this.saving || !this.canEdit) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const step = this.firstInvalidStep();
      if (step) {
        this.currentStep = step;
        this.focusFirstInvalidInStep(step);
        this.scrollToTop();
      }
      this.notificationService.showWarning(
        'في درجات خارج النطاق المسموح — يرجى مراجعة الحقول المميزة.',
        'التقييم غير صالح'
      );
      this.cdr.markForCheck();
      return;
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

          this.notificationService.showSuccess(
            existingId ? 'تم تعديل التقييم بنجاح' : 'تم حفظ التقييم بنجاح',
            'تم بنجاح'
          );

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
              getComponentErrorMessage(err, 'فشل حفظ التقييم')
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  councilResearchEvaluations: ResearchEvaluationRow[] = [];
  internationalResearchEvaluations: ResearchEvaluationRow[] = [];
  private savedResearchEvaluations: any[] = [];
  readonly councilResearchMode: ResearchEvaluationMode = 'council';
  readonly internationalResearchMode: ResearchEvaluationMode = 'international';
  readonly researchScoreMax = 7;

  get councilResearchEntriesForEval(): Array<Record<string, any>> {
    return this.getCouncilResearch().map((entry: any) => ({
      label: entry?.researchTitle || entry?.journalTitle || '—',
    }));
  }

  get internationalResearchEntriesForEval(): Array<Record<string, any>> {
    return this.getJournals().map((entry: any) => ({
      label: entry?.researchTitle || entry?.journalTitle || '—',
    }));
  }

  private loadResearchEvaluations(): void {
    const saved = this.savedResearchEvaluations || [];
    const council = this.getCouncilResearch();
    this.councilResearchEvaluations = council.map((entry: any, index) => {
      const previous = saved[index] || {};
      return {
        researchId: previous.researchId || entry?._id || null,
        role: previous.role ?? entry?.researcherRole ?? entry?.journalRole ?? null,
        quartile: previous.quartile ?? null,
        councilRating: previous.councilRating ?? entry?.councilRatingBand ?? null,
        isSpecialized: previous.isSpecialized ?? entry?.isSpecialized ?? null,
        score: typeof previous.score === 'number' ? previous.score : null,
        note: previous.note ?? null,
      };
    });
    this.internationalResearchEvaluations = this.getJournals().map((entry: any, index) => {
      const previous = saved[council.length + index] || {};
      return {
        researchId: previous.researchId || entry?._id || null,
        role: previous.role ?? entry?.researcherRole ?? entry?.journalRole ?? null,
        quartile: previous.quartile ?? entry?.wosClassification?.wosQuartile ?? null,
        councilRating: previous.councilRating ?? null,
        isSpecialized: previous.isSpecialized ?? entry?.isSpecialized ?? null,
        score: typeof previous.score === 'number' ? previous.score : null,
        note: previous.note ?? null,
      };
    });
  }

  onCouncilResearchEvaluationsChange(rows: ResearchEvaluationRow[]): void {
    this.councilResearchEvaluations = rows;
    this.cdr.markForCheck();
  }

  onInternationalResearchEvaluationsChange(rows: ResearchEvaluationRow[]): void {
    this.internationalResearchEvaluations = rows;
    this.cdr.markForCheck();
  }

  private buildPayload(): HumanEvaluationInput {
    const out: Record<string, unknown> = {};

    for (const g of this.groups) {
      // 🔑 درجة النشر العلمي الدولي تُرسل رقمًا مباشرًا في المستوى الأعلى
      if (g.key === 'councilApprovedResearchScore') {
        const value = this.scoreOf(g.key, 'councilApprovedResearchScore');
        if (value !== null) out[g.key] = value;
        continue;
      }

      const bucket: Record<string, number> = {};
      for (const c of g.criteria) {
        const value = this.scoreOf(g.key, c.path);
        if (value !== null) bucket[c.path] = value;
      }
      if (Object.keys(bucket).length === 0) continue;

      // 🔑 مطابقة للخلفية: تُرسل بنود المجموعة 6 داخل scientificActivity وليس كمجموعة مستقلة
      if (g.key === 'block6') {
        out['scientificActivity'] = {
          ...(out['scientificActivity'] || {}),
          ...bucket,
        };
      } else {
        out[g.key] = bucket;
      }
    }

    // درجات كل بحث (تُستخدم لحساب قسم النشر/التقييم العلمي تلقائيًا)
    const researchScores = this.researchScoresForm.controls
      .map((ctrl) => (ctrl as FormGroup).value as {
        researchScore: number | null;
        researcherRoleScore: number | null;
      })
      .map((val, idx) => ({
        researchId: this.researchEntries[idx]?.id || '',
        researchScore: val.researchScore ?? null,
        researcherRoleScore: val.researcherRoleScore ?? null,
      }))
      .filter(
        (item) =>
          item.researchId &&
          (item.researchScore !== null || item.researcherRoleScore !== null),
      );
    if (researchScores.length > 0) out['researchScores'] = researchScores;

    const researchRows = [
      ...this.councilResearchEvaluations,
      ...this.internationalResearchEvaluations,
    ].filter((row) => row.researchId);
    if (researchRows.length > 0) out['researchEvaluations'] = researchRows;

    return out as HumanEvaluationInput;
  }

  getStatusLabel(status: HumanAppreciationStatus): string {
    return HUMAN_STATUS_LABELS[status] ?? status;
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

  getAttachments(): HumanAttachment[] {
    return this.application?.attachments || [];
  }

  getPublishingImage(): string | null {
    return this.application?.internationalPublishing?.image || null;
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

  get administrativePositions(): { title: string; pdf: string | null }[] {
    const positions = (this.application as any)?.scientificActivity?.administrativePositions;
    if (!Array.isArray(positions)) return [];
    return positions.map((p: any) => ({
      title: Array.isArray(p?.title) ? p.title.join('، ') : p?.title || '—',
      pdf: p?.pdf || null,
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
      this.router.navigateByUrl('/judge/appreciation-human-applications');
      return;
    }
    this.router.navigateByUrl(`/judge/appreciation-human-applications/${id}`);
  }

  reload(): void {
    const id = this.applicationId;
    if (!id) return;
    this.load(id);
  }
  /** ✅ هل يخص هذا المعيار هذا النشاط؟ (للمطابقة في الخطوة 4) */
isCriterionForRow(
    row: { key: string; path: string },
    criterion: { path: string },
  ): boolean {
    if (!criterion.path) return false;
    // المطابقة على المفتاح الأخير (مثل award, grants, patents, isSupervised, ...)
    const criterionKey = criterion.path.split('.').pop() || criterion.path;
    return (
      row.key === criterionKey ||
      row.key === criterion.path ||
      row.path === criterion.path ||
      row.path.endsWith(criterion.path)
    );
  }

  /** ✅ هل فيه معايير في المجموعة دي لم تظهر في الأنشطة؟ */
  groupHasRemainingCriteria(group: HumanEvaluationGroup): boolean {
    if (group.key !== 'scientificActivity') return false;
    return group.criteria.some((c) => !this.isCriterionUsedInActivities(group, c));
  }

  /** ✅ هل المعيار ده تم استخدامه في الأنشطة؟ */
  isCriterionUsedInActivities(
    group: HumanEvaluationGroup,
    criterion: { path: string },
  ): boolean {
    if (!group || group.key !== 'scientificActivity') return false;
    return this.activitiesWithAttachments.some((row) =>
      this.isCriterionForRow(row, criterion),
    );
  }

  /** ✅ التقييم المقترح الإجمالي للأنشطة (للخطوة الرابعة) */
  get suggestedCountForStep4(): number {
    const group = this.groups.find((g) => g.key === 'scientificActivity');
    if (!group) return 0;
    return group.criteria.filter(
      (c) => this.suggestedOf(group.key, c.path) !== null,
    ).length;
  }
  trackByRow(index: number, row: any): string {
    return `${row.path}_${index}`;
  }

  trackByFile(index: number, file: HumanAttachment): string {
    return file.url || String(index);
  }
}
