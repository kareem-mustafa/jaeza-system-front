import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormArray, FormGroup } from '@angular/forms';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, takeUntil } from 'rxjs/operators';

import { HumanEncouragingService } from '../services/encouraging-human.service';
import { NotificationService } from '../../core/services/notification.service';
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
  HumanScoreDetail,
  HumanSuggestedGrades,
  HumanResearchScore,
  HUMAN_EVALUATION_GROUPS,
  HUMAN_RESEARCH_DETAIL,
} from '../models/encouraging-human.models';
import { INTERNATIONAL_RESEARCH_ITEMS } from '../../core/constants/evaluation-form.config';
import { ResearchEvaluationRow } from '../../core/award-form/research-evaluation-rows.component';
import { humanDetailsRoute, humanEvaluationRoute } from '../utils/encouraging-human-routes';

type ActionBannerTone = 'info' | 'neutral';
type ResearchPath = 'researchScore' | 'researcherRoleScore';

/** المجموعة التي تُحسب درجتها تلقائيًا من صفوف الأبحاث (القسم أ). */
const COUNCIL_SCORE_GROUP = 'councilApprovedResearchScore';

@Component({
  selector: 'app-encouraging-human-evaluation',
  templateUrl: './encouraging-human-evaluation.component.html',
  styleUrls: ['./encouraging-human-evaluation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanEncouragingEvaluationComponent implements OnInit, OnDestroy {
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

  applicationId: string | null = null;
  application: HumanEncouragingApplication | null = null;
  myEvaluationId: string | null = null;

  loading = true;
  saving = false;
  confirmingSubmit = false;
  error: string | null = null;

  groups: HumanEvaluationGroup[] = HUMAN_EVALUATION_GROUPS.map((g) => ({
    ...g,
    criteria: g.criteria.map((c) => ({ ...c })),
  }));

  /** بنود الاستمارة الرسمية للقسم ب (من قواعد التحكيم المشتركة). */
  readonly internationalResearchItems = INTERNATIONAL_RESEARCH_ITEMS;

  private readonly detailByKey = new Map<string, HumanScoreDetail>();

  actionBanner: { tone: ActionBannerTone; title: string; message: string } | null = null;

  judgmentStatus: string | null = null;
  readonly editableJudgmentStatuses = ['قيد المراجعة'];

  form!: FormGroup;
  reviewerForm!: FormGroup;
  notesForm!: FormGroup;

  /** أهداف الملاحظات: كل بند في القسمين ب/ج. */
  readonly noteTargets: ReadonlyArray<{ groupKey: string; path: string }> = [
    { groupKey: 'internationalResearchEvaluationScore', path: 'researchTypeScore' },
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

  /** اقتراحات النظام لدرجات الأبحاث (من الـbackend). */
  private researchSuggestions = new Map<string, HumanResearchScore>();

  /** درجات كل بحث (researchScores) — مطابق للباك. */
  researchScoresForm: FormArray = this.fb.array([]);

  councilResearchEvaluations: ResearchEvaluationRow[] = [];
  internationalResearchEvaluations: ResearchEvaluationRow[] = [];
  private savedResearchEvaluations: any[] = [];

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
      grades: this.service.getSuggestedGrades(id).pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ app, mine, grades }) => {
          // data فاضية من السيرفر (نجاح بدون بيانات) = صفحة بيضاء بدون رسالة —
          // نتعامل معها كخطأ تحميل عادي بكارت الخطأ وزر إعادة المحاولة
          if (!app) {
            this.error = 'تعذّر تحميل بيانات التقييم';
            this.cdr.markForCheck();
            return;
          }
          this.application = app;
          this.applyGrades(grades);
          this.buildForm();
          this.rebuildResearchScoresForm(mine);
          this.applyMyEvaluation(mine);
          this.syncPublishingScore();
          this.loadResearchEvaluations();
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

  private applyGrades(grades: HumanSuggestedGrades | null): void {
    this.detailByKey.clear();
    this.researchSuggestions.clear();

    for (const row of grades?.researchScores ?? []) {
      if (row?.researchId) {
        this.researchSuggestions.set(String(row.researchId), row);
      }
    }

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

    // تُملأ بيانات المحكّم من ملفه الشخصي، مع إتاحة التعديل قبل التقديم لأن
    // الاستمارة الرسمية تشترط الاسم والرقم الوطني والجوال والتخصص والتوقيع.
    const me: any = this.authService.getCurrentUser();
    const specialization =
      me?.specialization ||
      me?.department?.title ||
      me?.scientificDegree ||
      '';
    this.reviewerForm = this.fb.group({
      name: [me?.fullName || me?.name || ''],
      nationalId: [me?.NID || me?.nationalId || ''],
      mobile: [me?.phoneNumber || me?.mobile || ''],
      specialization: [specialization],
      signature: [me?.fullName || me?.name || ''],
    });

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

  /* ══════════ درجات الأبحاث (القسم أ) ══════════ */

  get researchEntries(): Array<{ id: string; title: string; fromCouncil: boolean }> {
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

  get RESEARCH_COUNCIL_MAX(): number {
    return HUMAN_RESEARCH_DETAIL.councilMaxResearchScore;
  }

  get RESEARCH_ROLE_MAX(): number {
    return HUMAN_RESEARCH_DETAIL.maxRoleScore;
  }

  researchMaxFor(fromCouncil: boolean): number {
    return fromCouncil ? this.RESEARCH_COUNCIL_MAX : this.RESEARCH_SCORE_MAX;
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
        note: this.fb.control(''),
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
    return this.getCouncilResearch().map((entry, index) => ({
      entry,
      formIndex: index,
    }));
  }

  get internationalResearchRows(): Array<{ entry: any; formIndex: number }> {
    const offset = this.getCouncilResearch().length;
    return this.getJournals().map((entry, index) => ({
      entry,
      formIndex: offset + index,
    }));
  }

  researchValue(formIndex: number, path: ResearchPath): number | null {
    const value = this.researchScoreControls()[formIndex]?.get(path)?.value;
    return value === null || value === undefined || value === '' ? null : Number(value);
  }

  private researchValidator(max: number) {
    return (control: { value: unknown }): Record<string, string> | null => {
      const raw = control.value;
      if (raw === null || raw === undefined || raw === '') return null;
      const value = Number(raw);
      if (!Number.isFinite(value)) return { numeric: 'يُرجى إدخال الدرجات بصيغة رقمية.' };
      if (value < 0) return { min: 'يُرجى إدخال درجة بقيمة غير سالبة.' };
      if (value > max) return { max: `يُرجى ألا تزيد هذه الدرجة عن ${max}.` };
      if (Math.round(value * 2) !== value * 2) {
        return { step: 'تُدخل الدرجات بخطوة 0.5.' };
      }
      return null;
    };
  }

  private rebuildResearchScoresForm(mine: any): void {
    const rows = this.researchEntries;
    const evaluation = mine?.evaluation?.evaluation ?? mine?.evaluation ?? mine;
    const existing = evaluation?.researchScores || mine?.researchScores || [];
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
          note: [prev?.note ?? ''],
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

  suggestedResearchScore(formIndex: number, path: ResearchPath): number | null {
    const entry = this.researchEntries[formIndex];
    if (!entry) return null;
    const value = this.researchSuggestions.get(entry.id)?.[path];
    return typeof value === 'number' ? value : null;
  }

  useResearchSuggestion(formIndex: number, path: ResearchPath): void {
    if (!this.canEdit) return;
    const value = this.suggestedResearchScore(formIndex, path);
    if (value === null) return;
    const max = this.researchMaxOf(formIndex, path);
    const control = this.researchScoreControls()[formIndex]?.get(path);
    control?.setValue(Math.min(Math.max(value, 0), max));
    control?.markAsDirty();
    this.syncPublishingScore();
    this.cdr.markForCheck();
  }

  useAllResearchSuggestions(): void {
    if (!this.canEdit) return;
    this.researchEntries.forEach((_, index) => {
      this.useResearchSuggestion(index, 'researchScore');
      this.useResearchSuggestion(index, 'researcherRoleScore');
    });
  }

  /** عدد حقول أبحاث القسم (أ) التي لها درجة مقترحة. */
  get researchSuggestionFieldsCount(): number {
    return this.researchEntries.reduce(
      (n, _entry, index) =>
        n +
        (this.suggestedResearchScore(index, 'researchScore') !== null ? 1 : 0) +
        (this.suggestedResearchScore(index, 'researcherRoleScore') !== null ? 1 : 0),
      0,
    );
  }

  /** يُحدِّث درجة قسم (أ) المحسوبة من صفوف الأبحاث. */
  private syncPublishingScore(): void {
    this.form
      ?.get(`${COUNCIL_SCORE_GROUP}.${COUNCIL_SCORE_GROUP}`)
      ?.setValue(this.sectionATotal, { emitEvent: false });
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
      if (Math.round(value * 2) !== value * 2) {
        return { step: 'تُدخل الدرجات بخطوة 0.5.' };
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

  suggestedOf(groupKey: string, path: string): number | null {
    const value = this.detailByKey.get(`${groupKey}.${path}`)?.suggested;
    return typeof value === 'number' ? value : null;
  }

  quantityOf(groupKey: string, path: string): number | null {
    const value = this.detailByKey.get(`${groupKey}.${path}`)?.quantity;
    return typeof value === 'number' ? value : null;
  }

  /** عدد بنود ب/ج التي لها درجة مقترحة (قسم أ يُحسب تلقائيًا من الأبحاث فلا يدخل هنا). */
  get suggestedCount(): number {
    return this.groups.reduce(
      (n, g) =>
        g.key === COUNCIL_SCORE_GROUP
          ? n
          : n + g.criteria.filter((c) => this.suggestedOf(g.key, c.path) !== null).length,
      0,
    );
  }

  /** إجمالي كل المقترحات في الأقسام أ + ب + ج. */
  get allSuggestionsCount(): number {
    return this.suggestedCount + this.researchSuggestionFieldsCount;
  }

  useSuggestion(groupKey: string, path: string): void {
    const value = this.suggestedOf(groupKey, path);
    if (value === null || !this.canEdit) return;
    const clamped = Math.min(Math.max(value, 0), this.maxOf(groupKey, path));
    const control = this.form.get(`${groupKey}.${path}`);
    control?.setValue(clamped);
    control?.markAsDirty();
    this.cdr.markForCheck();
  }

  applyAllSuggestions(): void {
    if (!this.canEdit) return;
    for (const group of this.groups) {
      if (group.key === COUNCIL_SCORE_GROUP) continue;
      for (const criterion of group.criteria) {
        if (this.suggestedOf(group.key, criterion.path) !== null) {
          this.useSuggestion(group.key, criterion.path);
        }
      }
    }
  }

  /** «تطبيق كل المقترحات»: أبحاث القسم أ + بنود القسمين ب وج دفعة واحدة. */
  applyAllSuggestionsEverywhere(): void {
    if (!this.canEdit) return;
    const count = this.allSuggestionsCount;
    if (!count) {
      this.notificationService.showWarning(
        'لا توجد درجات مقترحة لهذا الطلب.',
        'لا توجد مقترحات',
      );
      return;
    }
    this.applyAllSuggestions();
    this.useAllResearchSuggestions();
    this.syncPublishingScore();
    this.form.markAsDirty();
    this.notificationService.showSuccess(`تم تطبيق ${count} درجة مقترحة`, 'تم التطبيق');
    this.cdr.markForCheck();
  }

  private toWesternDigits(value: string): string {
    return value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }

  private cleanScoreInput(input: HTMLInputElement): string {
    const cleaned = this.toWesternDigits(input.value).replace(/[^0-9.]/g, '').slice(0, 3);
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
    if (groupKey === COUNCIL_SCORE_GROUP) this.syncPublishingScore();
  }

  stepScore(groupKey: string, path: string, delta: number): void {
    if (!this.canEdit) return;
    const control = this.form.get(`${groupKey}.${path}`);
    if (!control) return;
    const max = this.maxOf(groupKey, path);
    const next = Math.min(Math.max((Number(control.value) || 0) + delta, 0), max);
    control.setValue(next);
    control.markAsDirty();
    if (groupKey === COUNCIL_SCORE_GROUP) this.syncPublishingScore();
    this.cdr.markForCheck();
  }

  stepResearchScore(index: number, path: ResearchPath, delta: number): void {
    if (!this.canEdit) return;
    const control = this.researchScoreControls()[index]?.get(path);
    if (!control) return;
    const next = Math.min(Math.max((Number(control.value) || 0) + delta, 0), this.researchMaxOf(index, path));
    control.setValue(next);
    control.markAsDirty();
    this.syncPublishingScore();
    this.cdr.markForCheck();
  }

  private setResearchScoreFromInput(index: number, path: ResearchPath, input: HTMLInputElement): void {
    const control = this.researchScoreControls()[index]?.get(path);
    if (!control) return;
    const cleaned = this.cleanScoreInput(input);
    if (cleaned === '') {
      control.setValue(null);
      control.markAsDirty();
      this.syncPublishingScore();
      return;
    }
    const value = Number(cleaned);
    if (!Number.isFinite(value)) return;
    control.setValue(value);
    control.markAsDirty();
    this.syncPublishingScore();
  }

  onResearchBlur(index: number, path: ResearchPath, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    this.clampScoreInput(input, this.researchMaxOf(index, path));
    this.setResearchScoreFromInput(index, path, input);
  }

  get pendingSuggestionCount(): number {
    let pending = 0;
    for (const group of this.groups) {
      if (group.key === COUNCIL_SCORE_GROUP) continue;
      for (const criterion of group.criteria) {
        const suggested = this.suggestedOf(group.key, criterion.path);
        if (suggested !== null && this.scoreOf(group.key, criterion.path) !== suggested) pending++;
      }
    }
    this.researchEntries.forEach((_, index) => {
      (['researchScore', 'researcherRoleScore'] as ResearchPath[]).forEach((path) => {
        const suggested = this.suggestedResearchScore(index, path);
        if (suggested !== null && this.researchValue(index, path) !== suggested) pending++;
      });
    });
    return pending;
  }

  researchSuggestionPending(index: number, path: ResearchPath): boolean {
    const suggested = this.suggestedResearchScore(index, path);
    return suggested !== null && this.researchValue(index, path) !== suggested;
  }

  suggestionPending(groupKey: string, path: string): boolean {
    const suggested = this.suggestedOf(groupKey, path);
    return suggested !== null && this.scoreOf(groupKey, path) !== suggested;
  }

  get hasUnsavedChanges(): boolean {
    return !!this.form?.dirty || !!this.notesForm?.dirty || !!this.researchScoresForm?.dirty;
  }

  dismissBanner(): void {
    this.actionBanner = null;
  }

  groupTotal(group: HumanEvaluationGroup): number {
    return group.criteria.reduce((sum, c) => sum + (this.scoreOf(group.key, c.path) ?? 0), 0);
  }

  get bGroup(): HumanEvaluationGroup {
    return this.groups.find(
      (g) => g.key === 'internationalResearchEvaluationScore',
    ) as HumanEvaluationGroup;
  }

  get cGroup(): HumanEvaluationGroup {
    return this.groups.find((g) => g.key === 'scientificActivity') as HumanEvaluationGroup;
  }

  /* ══════════ إجماليات الأقسام والسقوف ══════════ */

  get sectionARaw(): number {
    return this.researchEntries.reduce(
      (sum, _entry, index) =>
        sum +
        (this.researchValue(index, 'researchScore') ?? 0) +
        (this.researchValue(index, 'researcherRoleScore') ?? 0),
      0,
    );
  }

  get sectionATotal(): number {
    return Math.min(45, this.sectionARaw);
  }

  get sectionACapped(): boolean {
    return this.sectionARaw > 45;
  }

  get sectionBTotal(): number {
    return Math.min(15, this.groupTotalByKey('internationalResearchEvaluationScore'));
  }

  get sectionBCapped(): boolean {
    return this.groupTotalByKey('internationalResearchEvaluationScore') > 15;
  }

  get sectionCTotal(): number {
    return Math.min(40, this.groupTotalByKey('scientificActivity'));
  }

  get sectionCCapped(): boolean {
    return this.groupTotalByKey('scientificActivity') > 40;
  }

  groupTotalByKey(key: string): number {
    const group = this.groups.find((g) => g.key === key);
    return group ? this.groupTotal(group) : 0;
  }

  get draftTotal(): number {
    return Math.min(100, this.sectionATotal + this.sectionBTotal + this.sectionCTotal);
  }

  get totalCapped(): boolean {
    return this.sectionATotal + this.sectionBTotal + this.sectionCTotal > 100;
  }

  /* ══════════ التقدم والاكتمال ══════════ */

  /** هل قيمة البند فارغة؟ (لتظليل الحقول التي تحتاج إدخالًا) */
  isScoreMissing(groupKey: string, path: string): boolean {
    if (groupKey === COUNCIL_SCORE_GROUP) return false;
    return this.scoreOf(groupKey, path) === null;
  }

  isResearchScoreMissing(formIndex: number, path: ResearchPath): boolean {
    return this.researchValue(formIndex, path) === null;
  }

  /** كل البنود المطلوبة: بنود ب/ج + (درجة البحث + درجة الدور) لكل بحث. */
  get criteriaCount(): number {
    return (
      this.groups
        .filter((g) => g.key !== COUNCIL_SCORE_GROUP)
        .reduce((n, g) => n + g.criteria.length, 0) +
      this.researchEntries.length * 2
    );
  }

  get filledCount(): number {
    let count = 0;
    for (const group of this.groups) {
      if (group.key === COUNCIL_SCORE_GROUP) continue;
      for (const criterion of group.criteria) {
        if (this.scoreOf(group.key, criterion.path) !== null) count++;
      }
    }
    this.researchEntries.forEach((_entry, index) => {
      if (this.researchValue(index, 'researchScore') !== null) count++;
      if (this.researchValue(index, 'researcherRoleScore') !== null) count++;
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
      return 'يجب بدء التحكيم أولًا من صفحة تفاصيل الطلب قبل تقدير الدرجات.';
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

  getAwardTitle(): string {
    const award: any = this.application?.awardId;
    return award && typeof award === 'object' ? award.title || '—' : '—';
  }

  /** سنة الجائزة من بيانات الجائزة (لا تُكتب يدويًا أبدًا). */
  getAwardYear(): string {
    const award: any = this.application?.awardId;
    const year = award && typeof award === 'object' ? award.year : null;
    return year ? String(year) : '';
  }

  /** عنوان الاستمارة الرسمي — سنة الجائزة تأتي من بيانات الجائزة. */
  get sheetTitle(): string {
    const year = this.getAwardYear();
    return year
      ? `استمارة تقييم لنيل جائزة الجامعة التشجيعية في عام (${year}) في العلوم الإنسانية والتربوية والتجارية`
      : 'استمارة تقييم لنيل جائزة الجامعة التشجيعية في العلوم الإنسانية والتربوية والتجارية';
  }

  /** شبكة عدّ الأبحاث لعمود درجة البند ب-1 (3 / 2 / 1) — مطابقة لمحرك الباك:
   *  بحث بربع أو مفهرس Scopus = 3، تقييم المجلس 4-7 = 2، تقييم المجلس 1-3 = 1. */
  get researchCountGrid(): Array<{ label: string; count: number }> {
    const app = this.application as any;
    const intl = Array.isArray(app?.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation
      : [];
    const council = Array.isArray(app?.councilApprovedResearch)
      ? app.councilApprovedResearch
      : [];
    const all = [...council, ...intl];
    const typePointsOf = (e: any): number => {
      if (!e) return 0;
      if (e.quartile || e.isScopusIndexed === true) return 3;
      const band = String(e.councilRatingBand || '');
      if (band === '1-2') return 1;
      if (['7', '5-6', '3-4'].includes(band)) return 2;
      return 0;
    };
    const counts = { scopus: 0, council_4_7: 0, council_1_3: 0 };
    for (const e of all) {
      const pts = typePointsOf(e);
      if (pts >= 3) counts.scopus += 1;
      else if (pts === 2) counts.council_4_7 += 1;
      else if (pts === 1) counts.council_1_3 += 1;
    }
    return [
      { label: 'Scopus', count: counts.scopus },
      { label: 'مجلس 4-7', count: counts.council_4_7 },
      { label: 'مجلس 1-3', count: counts.council_1_3 },
    ];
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
          typeof raw === 'number' ? (c.path === g.key ? raw : null) : ((raw || {})[c.path] ?? null);
        this.form.get(`${g.key}.${c.path}`)?.setValue(typeof value === 'number' ? value : null);
      }
    }

    const reviewer = (scores as any).reviewer;
    if (reviewer && typeof reviewer === 'object') {
      this.reviewerForm.patchValue(
        {
          name: reviewer.name || this.reviewerForm.get('name')?.value || '',
          nationalId: reviewer.nationalId || '',
          mobile: reviewer.mobile || '',
          specialization: reviewer.specialization || '',
          signature: reviewer.signature || '',
        },
        { emitEvent: false },
      );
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
        // تطبيقات القطاع الإنساني تخزّن quartile مباشرة؛ wosClassification مسار قديم.
        quartile: previous.quartile ?? entry?.quartile ?? entry?.wosClassification?.wosQuartile ?? null,
        councilRating: previous.councilRating ?? null,
        isSpecialized: previous.isSpecialized ?? entry?.isSpecialized ?? null,
        score: typeof previous.score === 'number' ? previous.score : null,
        note: previous.note ?? null,
      };
    });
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

  save(mode: 'draft' | 'submit'): void {
    if (!this.applicationId || this.saving || !this.canEdit) return;

    if (this.form.invalid || this.researchScoresForm.invalid) {
      this.form.markAllAsTouched();
      this.researchScoresForm.markAllAsTouched();
      this.notificationService.showWarning(
        'في درجات خارج النطاق المسموح — يرجى مراجعة الحقول المميزة.',
        'التقييم غير صالح',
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

          this.notificationService.showSuccess(
            mode === 'draft'
              ? 'تم حفظ المسودة بنجاح.'
              : existingId
                ? 'تم تقديم التقييم المعدّل بنجاح'
                : 'تم تقديم التقييم بنجاح',
            'تم بنجاح',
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

  /** الحقول المطلوبة قبل «تقديم التقييم» (المسودة لا تتطلب شيئًا). */
  private missingForSubmit(): string[] {
    const missing: string[] = [];

    for (const group of this.groups) {
      if (group.key === COUNCIL_SCORE_GROUP) continue;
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
      // درجة النشر العلمي الدولي تُرسل رقمًا مباشرًا في المستوى الأعلى
      if (g.key === COUNCIL_SCORE_GROUP) {
        const value = this.scoreOf(g.key, COUNCIL_SCORE_GROUP);
        if (value !== null) out[g.key] = value;
        continue;
      }

      const bucket: Record<string, number> = {};
      for (const c of g.criteria) {
        const value = this.scoreOf(g.key, c.path);
        if (value !== null) bucket[c.path] = value;
      }
      if (Object.keys(bucket).length === 0) continue;

      // مطابقة للخلفية: تُرسل بنود المجموعة 6 داخل scientificActivity وليس كمجموعة مستقلة
      if (g.key === 'block6') {
        out['scientificActivity'] = {
          ...((out['scientificActivity'] as object) || {}),
          ...bucket,
        };
      } else {
        out[g.key] = bucket;
      }
    }

    // درجات كل بحث (تُستخدم لحساب قسم النشر/التقييم العلمي تلقائيًا)
    const researchScores = this.researchScoresForm.controls
      .map(
        (ctrl) =>
          (ctrl as FormGroup).value as {
            researchScore: number | null;
            researcherRoleScore: number | null;
            note?: string | null;
          },
      )
      .map((val, idx) => {
        const row: Record<string, unknown> = {
          researchId: this.researchEntries[idx]?.id || '',
        };
        if (val.researchScore !== null && val.researchScore !== undefined) {
          row['researchScore'] = val.researchScore;
        }
        if (val.researcherRoleScore !== null && val.researcherRoleScore !== undefined) {
          row['researcherRoleScore'] = val.researcherRoleScore;
        }
        const note = String(val.note || '').trim();
        if (note) row['note'] = note;
        return row;
      })
      .filter(
        (item) =>
          !!item['researchId'] &&
          (item['researchScore'] !== undefined || item['researcherRoleScore'] !== undefined),
      );
    if (researchScores.length > 0) out['researchScores'] = researchScores;

    const notes: Record<string, string> = {};
    this.noteTargets.forEach((target, index) => {
      const text = String(this.notesForm?.get(`n${index}`)?.value || '').trim();
      if (text) notes[this.noteKeyOf(target.groupKey, target.path)] = text;
    });
    if (Object.keys(notes).length > 0) out['notes'] = notes;

    const reviewer = this.reviewerForm?.getRawValue() || {};
    out['reviewer'] = {
      name: String(reviewer.name || '').trim(),
      nationalId: String(reviewer.nationalId || '').trim(),
      mobile: String(reviewer.mobile || '').trim(),
      specialization: String(reviewer.specialization || '').trim(),
      signature: String(reviewer.signature || '').trim(),
    };

    const researchRows = [
      ...this.councilResearchEvaluations,
      ...this.internationalResearchEvaluations,
    ].filter((row) => row.researchId);
    if (researchRows.length > 0) out['researchEvaluations'] = researchRows;

    return out as HumanEvaluationInput;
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
}