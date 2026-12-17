import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  AuditLogRow,
  AuditMovement,
  ExceptionEvaluationDetail,
  ScoreGroup,
} from '../../core/models/exceptions';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcFinishConfirm, ExcFinishLine } from '../shared/exc-finish-modal.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import {
  ReferenceAttachment,
  ReferenceFact,
  communityCardData,
  criterionDetailsFor,
  detailKind,
  normalizeAttachments,
  quantityFor as quantityForReference,
  researchDetailsFor,
  researchHintFor,
  researchTitleFor,
} from './evaluation-reference';

interface EditableResearchRow {
  groupKey: string;
  researchId: string;
  researchScore: number | null;
  researcherRoleScore: number | null;
  note: string;
}

@Component({
  selector: 'app-exception-evaluation-detail',
  templateUrl: './exception-evaluation-detail.component.html',
  styleUrls: ['./exception-evaluation-detail.component.css'],
})
export class ExceptionEvaluationDetailComponent implements OnInit, OnDestroy {
  detail: ExceptionEvaluationDetail | null = null;
  isLoading = false;
  isSaving = false;
  loadError = '';
  evaluationId = '';

  readonly judgingStatusOptions: SearchableSelectOption[] = [
    { value: 'not_started', label: 'لم يبدأ التحكيم' },
    { value: 'started', label: 'بدأ التحكيم' },
    { value: 'finished', label: 'أنهى التحكيم' }
  ];

  readonly verdictSelectOptions: SearchableSelectOption[] = [
    { value: 'قيد المراجعة', label: 'قيد المراجعة' },
    { value: 'مقبول', label: 'مقبول' },
    { value: 'مرفوض', label: 'مرفوض' },
    { value: 'مستبدل', label: 'مستبدل' }
  ];

  historyVisible = false;
  historyMovements: AuditMovement[] = [];

  finishVisible = false;
  finishLines: ExcFinishLine[] = [];

  /** قيم المعايير القابلة للتحرير بمفتاح المسار الكامل (أو مفتاح القيمة المفردة) */
  values: Record<string, number | null> = {};
  /** ملاحظات الاستمارة بمفتاح مسار البند أو مفتاح القسم */
  notesMap: Record<string, string> = {};
  private originalNotes: Record<string, string> = {};
  researchRows: EditableResearchRow[] = [];
  judgingStatus = 'not_started';
  verdictStatus = '';

  reason = '';

  fieldErrors: Record<string, string> = {};

  showReopenConfirm = false;
  showStartConfirm = false;
  restoreRow: AuditLogRow | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  basePath = '/admin/exceptions';
  private readonly notificationService = inject(NotificationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private exceptionsService: ExceptionsService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.evaluationId = this.route.snapshot.paramMap.get('id') || '';
    if (this.evaluationId) this.loadDetail();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadDetail(): void {
    this.isLoading = true;
    this.loadError = '';
    this.exceptionsService
      .getEvaluation(this.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isLoading = false;
          this.applyDetail(res.data);
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = getComponentErrorMessage(err, 'تحميل التحكيم');
          this.notificationService.showError(err, this.loadError);
        },
      });
  }

  private applyDetail(detail: ExceptionEvaluationDetail): void {
    this.detail = detail;
    if (this.historyVisible) {
      this.historyMovements = groupAuditRows(detail.history || []);
    }
    this.judgingStatus = detail.judgingStatus || 'not_started';
    this.verdictStatus = detail.statusOfJudgment || '';
    this.reason = '';
    this.fieldErrors = {};
    this.values = {};
    this.notesMap = {};
    this.originalNotes = {};
    const rawNotes = (detail.evaluation as { notes?: unknown } | undefined)?.notes;
    if (rawNotes && typeof rawNotes === 'object' && !Array.isArray(rawNotes)) {
      for (const [key, value] of Object.entries(rawNotes as Record<string, unknown>)) {
        if (typeof value === 'string' && value.trim()) {
          this.notesMap[key] = value;
          this.originalNotes[key] = value;
        }
      }
    }
    this.researchRows = [];
    for (const group of detail.groups || []) {
      for (const [key, value] of Object.entries(group.notes || {})) {
        if (typeof value === 'string' && value.trim()) {
          this.notesMap[key] = value;
          this.originalNotes[key] = value;
        }
      }
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          this.values[item.path] = item.value;
        }
      } else if (group.kind === 'scalar') {
        this.values[group.key] = group.value ?? null;
      } else if (group.kind === 'researchRows') {
        for (const row of group.rows || []) {
          this.researchRows.push({
            groupKey: group.key,
            researchId: row.researchId,
            researchScore: row.researchScore,
            researcherRoleScore: row.researcherRoleScore,
            note: row.note || '',
          });
        }
      }
    }
  }

  /* --------------------------- Preview totals --------------------------- */

  groupPreviewTotal(group: ScoreGroup): number {
    let sum = 0;
    if (group.kind === 'scalar') {
      // القيمة المشتقة من صفوف أبحاث: المعاينة من الصفوف المشار إليها في
      // derivedFrom (قد يجمع مجموعتين بعلامة +) بسقف القيمة المفردة.
      if (group.derivedFrom) {
        const sourceKeys = group.derivedFrom
          .split('+')
          .map((part) => part.trim())
          .filter(Boolean);
        const hasSourceRows = (this.detail?.groups || []).some(
          (g) => g.kind === 'researchRows' && sourceKeys.includes(g.key),
        );
        if (hasSourceRows) {
          sum = this.researchRows
            .filter((r) => sourceKeys.includes(r.groupKey))
            .reduce((acc, r) => acc + this.num(r.researchScore) + this.num(r.researcherRoleScore), 0);
          return round2(group.max != null ? Math.min(sum, group.max) : sum);
        }
      }
      const value = this.num(this.values[group.key]);
      return round2(group.max != null ? Math.min(value, group.max) : value);
    }
    if (group.kind === 'researchRows') {
      for (const row of this.researchRows.filter((r) => r.groupKey === group.key)) {
        sum += this.num(row.researchScore) + this.num(row.researcherRoleScore);
      }
      return round2(sum);
    }
    for (const item of group.items || []) sum += this.num(this.values[item.path]);
    const capped = group.totalMax != null ? Math.min(sum, group.totalMax) : sum;
    return round2(capped);
  }

  get grandPreviewTotal(): number {
    if (!this.detail) return 0;
    let sum = 0;
    for (const group of this.detail.groups || []) {
      if (group.kind === 'researchRows') continue;
      sum += this.groupPreviewTotal(group);
    }
    return round2(Math.min(sum, 100));
  }

  groupMax(group: ScoreGroup): number | null {
    return group.totalMax ?? group.max ?? null;
  }

  groupPercent(group: ScoreGroup): number {
    const max = this.groupMax(group);
    if (!max) return 0;
    const pct = (this.groupPreviewTotal(group) / max) * 100;
    return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  judgingLabel(status?: string | null): string {
    switch (status) {
      case 'started':
        return 'بدأ التحكيم';
      case 'finished':
        return 'أنهى التحكيم';
      case 'not_started':
        return 'لم يبدأ التحكيم';
      default:
        return status ? 'حالة تحكيم غير معروفة' : '—';
    }
  }

  goBack(): void {
    this.router.navigate([`${this.basePath}/evaluations`]);
  }

  /** أيقونة القسم وحرفه (أ/ب/ج) بالترتيب — كما في أقسام استمارة تحكيم المحكّم بالظبط. */
  sectionIcon(index: number): string {
    return ['fa-book', 'fa-microscope', 'fa-users'][index % 3];
  }

  sectionLetter(index: number): string {
    return ['أ', 'ب', 'ج'][index % 3];
  }

  /** هل مجموعة الأبحاث دي أبحاث مقيمة من المجلس الأعلى (كما في صفوف تحكيم المحكّم)؟ */
  /**
   * أبحاث المجلس الأعلى لا تحمل درجة دور باحث في نظام الدرجات (بناة التقارير
   * يستخدم withRole:false لها، ولا حقل دور في مخططها). نعتمد على الشكل أولًا:
   * مجموعة صفوف بلا حد لدرجة الدور في rowMaxes ليست لها درجة دور، والمفتاح
   * المعروف councilApproved يبقى مطابقًا حتى لو جاء rowMaxes فارغًا.
   */
  isCouncilGroup(group: ScoreGroup | null | undefined): boolean {
    if (!group) return false;
    if (group.key === 'councilApproved') return true;
    if (group.kind !== 'researchRows') return false;
    return !Object.prototype.hasOwnProperty.call(group.rowMaxes || {}, 'researcherRoleScore');
  }

  /** وسم نوع البحث في صف تحكيم المحكّم — للقطاع الإنساني فقط، وبنفس نصوصه وألوانه. */
  researchTag(group: ScoreGroup): { label: string; className: string } | null {
    const entryKey = this.detail?.entryKey;
    if (
      entryKey !== 'superiority-human' &&
      entryKey !== 'encouraging-human' &&
      entryKey !== 'appreciation-human'
    ) {
      return null;
    }
    return this.isCouncilGroup(group)
      ? { label: 'بحث مقيم من المجلس الأعلى', className: 'item-tag--council' }
      : { label: 'بحث مقيم دوليًا', className: 'item-tag--international' };
  }

  /** لهجة القسم بالتناوب (أ/ب/ج) كما في صفحة التحكيم الأصلية. */
  accentClass(index: number): string {
    return ['a', 'b', 'c'][index % 3];
  }

  stepScore(path: string, max: number | null | undefined, delta: number): void {
    if (this.isSaving) return;
    const next = this.num(this.values[path]) + delta;
    this.values[path] = round2(Math.min(Math.max(next, 0), max ?? Number.POSITIVE_INFINITY));
  }

  onScoreBlur(path: string, max: number | null | undefined): void {
    const raw = this.values[path] as unknown;
    if (raw === null || raw === undefined || raw === '') {
      this.values[path] = raw === '' ? null : (raw as null);
      return;
    }
    const cleaned = typeof raw === 'string' ? this.cleanScoreString(raw) : raw;
    this.values[path] = round2(
      Math.min(Math.max(this.num(cleaned as number | null), 0), max ?? Number.POSITIVE_INFINITY),
    );
  }

  /* ───────── تنقية إدخال الدرجة أثناء الكتابة (نفس سلوك استمارة المحكّم) ───────── */

  private toWesternDigits(value: string): string {
    return value
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }

  private cleanScoreString(value: string): string {
    // توحيد الفاصلة العشرية (العربية/الفارسية/الفاصلة العادية) إلى نقطة.
    return this.toWesternDigits(value)
      .replace(/[٫٬,]/g, '.')
      .replace(/[^0-9.]/g, '')
      .slice(0, 6);
  }

  private cleanScoreInput(input: HTMLInputElement): string {
    const cleaned = this.cleanScoreString(input.value);
    if (cleaned !== input.value) input.value = cleaned;
    return cleaned;
  }

  onScoreInput(path: string, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    const cleaned = this.cleanScoreInput(input);
    if (cleaned === '') {
      this.values[path] = null;
      return;
    }
    // ننتظر اكتمال الكسر («2.») حتى لا يمسح التحديث النقطة من الحقل.
    if (cleaned.endsWith('.')) {
      this.values[path] = cleaned as unknown as number;
      return;
    }
    const value = Number(cleaned);
    if (Number.isFinite(value)) this.values[path] = value;
  }

  onResearchScoreInput(
    row: EditableResearchRow,
    field: 'researchScore' | 'researcherRoleScore',
    event: Event,
  ): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    const cleaned = this.cleanScoreInput(input);
    if (cleaned === '') {
      row[field] = null;
      this.syncMappedLeaves(row.groupKey);
      return;
    }
    if (cleaned.endsWith('.')) {
      row[field] = cleaned as unknown as number;
      return;
    }
    const value = Number(cleaned);
    if (Number.isFinite(value)) {
      row[field] = value;
      this.syncMappedLeaves(row.groupKey);
    }
  }

  scorePercent(path: string, max: number | null | undefined): number {
    if (!max) return 0;
    const pct = (this.num(this.values[path] as number | null) / max) * 100;
    return Math.max(0, Math.min(100, pct));
  }

  stepResearch(
    row: EditableResearchRow,
    field: 'researchScore' | 'researcherRoleScore',
    max: number | null | undefined,
    delta: number,
  ): void {
    if (this.isSaving) return;
    const next = this.num(row[field]) + delta;
    row[field] = round2(Math.min(Math.max(next, 0), max ?? Number.POSITIVE_INFINITY));
    this.syncMappedLeaves(row.groupKey);
  }

  onResearchBlur(
    row: EditableResearchRow,
    field: 'researchScore' | 'researcherRoleScore',
    max: number | null | undefined,
  ): void {
    const raw = row[field] as unknown;
    if (raw === null || raw === undefined || raw === '') {
      row[field] = raw === '' ? null : (raw as null);
      return;
    }
    const cleaned = typeof raw === 'string' ? this.cleanScoreString(raw) : raw;
    row[field] = round2(
      Math.min(Math.max(this.num(cleaned as number | null), 0), max ?? Number.POSITIVE_INFINITY),
    );
    this.syncMappedLeaves(row.groupKey);
  }

  /** حرف المتقدم لأفاتار‏ الترويسة. */
  applicantInitial(): string {
    return (this.detail?.applicant?.fullName || '؟').trim().charAt(0) || '؟';
  }

  /**
   * للقطاع العام: مجموع درجتي كل بحث يُغذّي بند القسم المجمّع المقابل
   * (mapsTo من الباك) في المعاينة فور تعديل أي صف — بنفس سقف البند.
   */
  private syncMappedLeaves(groupKey: string): void {
    const group = (this.detail?.groups || []).find((g) => g.key === groupKey);
    if (!group?.mapsTo) return;
    const rows = this.researchRows.filter((r) => r.groupKey === groupKey);
    for (const [field, path] of Object.entries(group.mapsTo)) {
      const leaf = field as 'researchScore' | 'researcherRoleScore';
      const sum = rows.reduce((acc, r) => acc + this.num(r[leaf]), 0);
      const itemMax = this.findItemMax(path);
      this.values[path] = round2(itemMax != null ? Math.min(sum, itemMax) : sum);
    }
  }

  private findItemMax(path: string): number | null {
    for (const group of this.detail?.groups || []) {
      for (const item of group.items || []) {
        if (item.path === path) return item.max ?? null;
      }
    }
    return null;
  }

  /** بنود مجمّعة تُغذّيها صفوف الأبحاث (تُعرض للقراءة فقط). */
  get mappedItemPaths(): Set<string> {
    const paths = new Set<string>();
    for (const group of this.detail?.groups || []) {
      if (group.mapsTo) Object.values(group.mapsTo).forEach((p) => paths.add(p));
    }
    return paths;
  }

  isMappedItem(path: string): boolean {
    return this.mappedItemPaths.has(path);
  }

  /**
   * مجموعات صفوف الأبحاث المصدر لقيمة مشتقة (derivedFrom):
   * تُعرض صفوفها داخل قسمها نفسه فيعُدّل كل بحث درجته في مكانه،
   * بدل الرقم المجمّع المقروء فقط — والدرجات متفILLة من الباك في researchRows.
   */
  derivedSourceGroups(group: ScoreGroup): ScoreGroup[] {
    if (!group?.derivedFrom) return [];
    const keys = group.derivedFrom
      .split('+')
      .map((part) => part.trim())
      .filter(Boolean);
    return (this.detail?.groups || []).filter(
      (g) => g.kind === 'researchRows' && keys.includes(g.key),
    );
  }

  /**
   * مفاتيح العرض البحثي: مجموعتا صفوف الأبحاث (درجات الأبحاث، درجات أبحاث المجلس
   * المعتمدة) ودرجتاهما المجمّعتان. تُعرض كلها في كتلة واحدة أعلى الاستمارة،
   * لا كبنود داخل قائمة الأقسام، والقيم وحدودها تبقى كما هي في الحمولة والحساب.
   */
  readonly hiddenAggregateKeys = ['councilApprovedResearchScore', 'internationalResearchScore'];

  /** الدرجة المجمّعة لكل الأبحاث: لا تُعرض لأن الدرجة تُدخل لكل بحث في صفوفه. */
  isHiddenAggregate(key: string): boolean {
    return this.hiddenAggregateKeys.includes(key);
  }

  /** كتلة الأبحاث أعلى الاستمارة: صفوف الأبحاث فقط، بترتيب الباك نفسه. */
  get researchTopGroups(): ScoreGroup[] {
    return (this.detail?.groups || []).filter((group) => group.kind === 'researchRows');
  }

  /** أقسام الاستمارة: كل ما ليس صفوف أبحاث ولا درجة بحث مجمّعة. */
  get sectionGroups(): ScoreGroup[] {
    return (this.detail?.groups || []).filter(
      (group) => group.kind !== 'researchRows' && !this.isHiddenAggregate(group.key),
    );
  }

  /** موضع المجموعة في ترتيب الباك، لتثبيت لون القسم وحرفه بعد إعادة الترتيب. */
  groupIndex(group: ScoreGroup): number {
    return (this.detail?.groups || []).indexOf(group);
  }

  /** قسم صفوف أبحاث يُعرض داخل قسمه المشتق — يُخفى كقسم مستقل حتى لا يتكرر محرّره مرتين. */
  isConsumedResearchKey(key: string): boolean {
    return (this.detail?.groups || []).some((g) =>
      this.derivedSourceGroups(g).some((source) => source.key === key),
    );
  }

  researchPercent(
    row: EditableResearchRow,
    field: 'researchScore' | 'researcherRoleScore',
    max: number | null | undefined,
  ): number {
    if (!max) return 0;
    const pct = (this.num(row[field]) / max) * 100;
    return Math.max(0, Math.min(100, pct));
  }

  private num(value: number | null | undefined): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  /* ------------------------- Single-select helpers ------------------------- */

  get judgingSelected(): string[] {
    return this.judgingStatus ? [this.judgingStatus] : [];
  }

  get verdictSelected(): string[] {
    return this.verdictStatus ? [this.verdictStatus] : [];
  }

  onJudgingChange(values: string[]): void {
    const next = values[values.length - 1];
    if (next) this.judgingStatus = next;
  }

  /** بعد أول بداية لا تظهر «لم يبدأ التحكيم» في قائمة الحالة مجددًا. */
  get judgingOptions(): SearchableSelectOption[] {
    const original = this.detail?.judgingStatus;
    const started =
      this.judgingStatus !== 'not_started' || (original !== undefined && original !== 'not_started');
    if (started) {
      return this.judgingStatusOptions.filter((option) => option.value !== 'not_started');
    }
    return this.judgingStatusOptions;
  }

  get hasChanges(): boolean {
    if (!this.detail) return false;
    if (this.judgingStatus !== (this.detail.judgingStatus || 'not_started')) return true;
    if ((this.verdictStatus || null) !== (this.detail.statusOfJudgment || null)) return true;
    for (const group of this.detail.groups || []) {
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          if (this.num(this.values[item.path]) !== this.num(item.value)) return true;
        }
      } else if (group.kind === 'scalar') {
        if (!group.derivedFrom && this.num(this.values[group.key]) !== this.num(group.value)) return true;
      } else if (group.kind === 'researchRows') {
        for (const row of group.rows || []) {
          const editable = this.researchRows.find(
            (r) => r.groupKey === group.key && r.researchId === row.researchId,
          );
          if (!editable) continue;
          if (this.num(editable.researchScore) !== this.num(row.researchScore)) return true;
          if (this.num(editable.researcherRoleScore) !== this.num(row.researcherRoleScore)) return true;
          if ((editable.note || '').trim() !== (row.note || '').trim()) return true;
        }
      }
    }
    const noteKeys = new Set([...Object.keys(this.originalNotes), ...Object.keys(this.notesMap)]);
    for (const key of noteKeys) {
      if ((this.notesMap[key] || '').trim() !== (this.originalNotes[key] || '').trim()) return true;
    }
    return false;
  }

  get saveDisabled(): boolean {
    return this.isSaving || !this.hasChanges;
  }

  /** حالة التحكيم الأصلية (قبل تعديلات الشاشة) لمصفوفة الأزرار. */
  get originalJudgingStatus(): string {
    return this.detail?.judgingStatus || 'not_started';
  }

  onVerdictChange(values: string[]): void {
    this.verdictStatus = values[values.length - 1] || '';
  }

  get historyMetaText(): string {
    if (!this.detail) return '';
    return [this.detail.prize?.title, this.detail.sector?.title, this.detail.judge?.fullName]
      .filter(Boolean)
      .join(' · ');
  }

  /* -------------------------------- HistoryModal --------------------------------- */

  openHistoryModal(): void {
    this.historyMovements = groupAuditRows(this.detail?.history || []);
    this.historyVisible = true;
  }

  closeHistory(): void {
    this.historyVisible = false;
  }

  /* ----------------------------- Finish modal ------------------------------ */

  openFinish(): void {
    if (!this.detail) return;
    const lines: ExcFinishLine[] = [];
    for (const group of this.detail.groups || []) {
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          const value = this.values[item.path];
          lines.push({ label: item.label, value: item.max != null ? `${value ?? '—'} / ${item.max}` : `${value ?? '—'}` });
        }
      } else if (group.kind === 'scalar') {
        const value = this.groupPreviewTotal(group);
        lines.push({ label: group.label, value: group.max != null ? `${value} / ${group.max}` : `${value}` });
      } else if (group.kind === 'researchRows') {
        for (const row of this.researchRows.filter((r) => r.groupKey === group.key)) {
          lines.push({
            label: `${group.label} · بحث ${row.researchId.slice(0, 8)}`,
            value: `بحث ${row.researchScore ?? '—'} + دور الباحث ${row.researcherRoleScore ?? '—'} = ${this.rowTotal(row)}`,
          });
        }
      }
    }
    this.finishLines = lines;
    this.finishVisible = true;
  }

  closeFinish(): void {
    this.finishVisible = false;
  }

  confirmFinish(confirm: ExcFinishConfirm): void {
    this.finishVisible = false;
    this.judgingStatus = 'finished';
    this.verdictStatus = confirm.verdict || '';
    this.reason = confirm.reason || '';
    this.save();
  }

  /* ------------------------------- Save --------------------------------- */

  private buildPayload(): Record<string, unknown> {
    const evaluation: Record<string, unknown> = {};
    if (!this.detail) return evaluation;
    for (const group of this.detail.groups || []) {
      if (group.kind === 'object') {
        const bucket: Record<string, unknown> = {};
        for (const item of group.items || []) {
          const value = this.values[item.path];
          if (value !== null && value !== undefined && value !== ('' as unknown)) {
            bucket[item.key] = value;
          }
        }
        evaluation[group.key] = bucket;
      } else if (group.kind === 'scalar') {
        // القيم المشتقة تُحسب من صفوف الأبحاث في الباك — لا تُرسل من هنا.
        if (group.derivedFrom) continue;
        const value = this.values[group.key];
        if (value !== null && value !== undefined) evaluation[group.key] = value;
      } else if (group.kind === 'researchRows') {
        evaluation[group.key] = this.researchRows
          .filter((row) => row.groupKey === group.key)
          .map((row) => ({
            researchId: row.researchId,
            researchScore: row.researchScore,
            researcherRoleScore: row.researcherRoleScore,
            note: row.note,
          }));
      }
    }
    const notesPayload: Record<string, string> = {};
    for (const key of Object.keys(this.notesMap)) {
      notesPayload[key] = (this.notesMap[key] || '').trim();
    }
    if (Object.keys(notesPayload).length > 0) evaluation['notes'] = notesPayload;
    return evaluation;
  }

  save(): void {
    if (!this.detail || this.saveDisabled) return;
    this.isSaving = true;
    this.fieldErrors = {};
    this.exceptionsService
      .updateEvaluation(this.evaluationId, {
        evaluation: this.buildPayload(),
        judgingStatus: this.judgingStatus,
        statusOfJudgment: this.verdictStatus || null,
        reason: this.reason.trim() ? this.reason.trim() : null,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.applyDetail(res.data);
          this.notificationService.showSuccess('تم حفظ تعديلات التحكيم بنجاح');
        },
        error: (err) => {
          this.isSaving = false;
          this.captureFieldError(err);
          this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ التحكيم'));
        },
      });
  }

  askReopen(): void {
    this.showReopenConfirm = true;
  }

  cancelReopen(): void {
    this.showReopenConfirm = false;
  }

  confirmReopen(): void {
    this.showReopenConfirm = false;
    this.judgingStatus = 'started';
    this.save();
  }

  askStart(): void {
    this.showStartConfirm = true;
  }

  cancelStart(): void {
    this.showStartConfirm = false;
  }

  confirmStart(): void {
    this.showStartConfirm = false;
    this.judgingStatus = 'started';
    this.reason = 'بدء التحكيم من صفحة تفاصيل التحكيم';
    this.save();
  }

  private captureFieldError(err: unknown): void {
    const body = (err as { error?: { field?: string; message?: string } })?.error;
    if (body && body.field) {
      this.fieldErrors[body.field] = body.message || 'درجة غير صالحة';
    }
  }

  fieldError(path: string): string {
    if (this.fieldErrors[path]) return this.fieldErrors[path];

    // فاليديشن عميل بنفس رسائل استمارة المحكّم (رقمية · غير سالبة · لا تزيد عن العظمى)
    const researchMatch = path.match(/^evaluation\.(.+)\.([^.]+)\.(researchScore|researcherRoleScore)$/);
    if (researchMatch) {
      const row = this.researchRows.find(
        (r) => r.groupKey === researchMatch[1] && r.researchId === researchMatch[2],
      );
      if (!row) return '';
      const field = researchMatch[3] as 'researchScore' | 'researcherRoleScore';
      const group = (this.detail?.groups || []).find((g) => g.key === researchMatch[1]);
      return this.scoreValidationMessage(row[field], group?.rowMaxes?.[field] ?? null);
    }
    const scalarGroup = (this.detail?.groups || []).find((g) => g.kind === 'scalar' && g.key === path);
    const max = this.findItemMax(path) ?? scalarGroup?.max ?? null;
    return this.scoreValidationMessage(this.values[path], max);
  }

  private scoreValidationMessage(raw: unknown, max: number | null): string {
    if (raw === null || raw === undefined || raw === '') return '';
    const value = Number(typeof raw === 'string' ? this.cleanScoreString(raw) : raw);
    if (!Number.isFinite(value)) return 'يُرجى إدخال الدرجات بصيغة رقمية صحيحة.';
    if (value < 0) return 'يُرجى إدخال درجة بقيمة غير سالبة.';
    if (max != null && value > max) return `يُرجى ألا تزيد هذه الدرجة عن ${max}.`;
    return '';
  }

  /* ------------------------------ Restore ------------------------------- */

  onRestoreRequested(change: AuditMovementChange): void {
    this.restoreRow = {
      _id: change._id || '',
      entityType: 'evaluation',
      entityId: this.evaluationId,
      field: change.field,
      before: change.from ?? null,
      after: change.to ?? null,
      actor: null,
    } as AuditLogRow;
    this.showRestoreConfirm = true;
  }

  cancelRestore(): void {
    this.showRestoreConfirm = false;
    this.restoreRow = null;
  }

  confirmRestore(): void {
    if (!this.restoreRow) return;
    this.busyRestoreId = this.restoreRow._id;
    this.exceptionsService
      .restoreHistory(this.restoreRow._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showSuccess('تم استرجاع القيمة السابقة');
          this.loadDetail();
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  /* ---------- البيانات المرجعية والمرفقات (نفس صفحة تحكيم المحكّم) ---------- */

  attachmentsOpen = false;
  fileLoadingUrl: string | null = null;

  /** صف البحث الخام من بيانات الطلب المرجعية بمطابقة المعرّف. */
  private researchRawEntry(researchId: string): Record<string, unknown> | null {
    const application = this.detail?.application as Record<string, unknown> | null | undefined;
    if (!application || !researchId) return null;
    for (const value of Object.values(application)) {
      if (!Array.isArray(value)) continue;
      for (const item of value) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const id = String(rec['_id'] ?? rec['researchId'] ?? '');
          if (id && id === researchId) return rec;
        }
      }
    }
    return null;
  }

  researchTitle(row: EditableResearchRow): string {
    return researchTitleFor(this.researchRawEntry(row.researchId)) || `بحث ${row.researchId.slice(0, 8)}…`;
  }

  researchHint(row: EditableResearchRow): string {
    return researchHintFor(this.detail?.entryKey, this.researchRawEntry(row.researchId), row.groupKey);
  }

  researchFacts(row: EditableResearchRow): ReferenceFact[] {
    return researchDetailsFor(this.detail?.entryKey, this.researchRawEntry(row.researchId));
  }

  criterionFacts(groupKey: string, path: string): ReferenceFact[] {
    return criterionDetailsFor(this.detail?.entryKey, groupKey, path, this.detail?.application);
  }

  quantityFor(groupKey: string, path: string): number | null {
    return quantityForReference(this.detail?.entryKey, groupKey, path, this.detail?.application);
  }

  factKind(label: string, value: string): 'count' | 'name' | 'info' {
    return detailKind(label, value);
  }

  attachmentsList(): ReferenceAttachment[] {
    return normalizeAttachments(this.detail?.entryKey, this.detail?.application);
  }

  communityActivitiesList(): Array<{ title: string; count: number | null; file: string | null }> {
    if (this.detail?.entryKey !== 'superiority-general') return [];
    return communityCardData(this.detail?.application).activities;
  }

  administrativePositionsList(): Array<{ title: string; file: string | null }> {
    if (this.detail?.entryKey !== 'superiority-general') return [];
    return communityCardData(this.detail?.application).positions;
  }

  toggleAttachments(): void {
    this.attachmentsOpen = !this.attachmentsOpen;
  }

  trackByFile(index: number, file: ReferenceAttachment): string {
    return file.url || String(index);
  }

  isImageFile(url: string): boolean {
    return /\.(jpe?g|png|gif|webp)$/i.test(String(url || '').split('?')[0]);
  }

  isFileLoading(url: string): boolean {
    return this.fileLoadingUrl === url;
  }

  /** فتح مرفق محفوظ في نافذة المعاينة المشتركة — كما في صفحات المحكّم. */
  viewFile(url: string | null | undefined, name: string): void {
    if (!url || this.fileLoadingUrl) return;
    this.fileLoadingUrl = url;
    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.fileLoadingUrl = null;
          this.previewService.open(blob, name);
        },
        error: async (err) => {
          this.fileLoadingUrl = null;
          const message = await this.fileService.parseBlobError(err);
          this.notificationService.showError(message, 'تعذّر فتح المرفق');
        },
      });
  }

  rowTotal(row: EditableResearchRow): number {
    return round2(this.num(row.researchScore) + this.num(row.researcherRoleScore));
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
