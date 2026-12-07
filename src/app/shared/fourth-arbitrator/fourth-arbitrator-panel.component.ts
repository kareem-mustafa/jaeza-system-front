import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { environment } from '../../environments/environment';

interface JudgeOptionLike {
  id?: string;
  _id?: string;
  fullName?: string;
  email?: string;
  scientificDegree?: string | null;
  college?: any;
  department?: any;
}

interface FourthReason {
  code: string;
  message: string;
}

interface FourthStatusPayload {
  eligible: boolean;
  allowed: boolean;
  reasons: FourthReason[];
  finishedJudgeIds: string[];
  primaryJudgeIds: string[];
  fourthArbitrator: {
    judgeId?: string | null;
    status?: string | null;
    activatedAt?: string | null;
  } | null;
}

/**
 * لوحة المحكّم الرابع — مكوّن مشترك بين الجوائز الست.
 * يتعامل مباشرة مع مسار الباك الموحّد GET/POST `/:id/fourth-arbitrator`
 * لأن الشروط كلها في الباك، والواجهة تعرضها فقط.
 */
@Component({
  selector: 'app-fourth-arbitrator-panel',
  templateUrl: './fourth-arbitrator-panel.component.html',
  styleUrls: ['./fourth-arbitrator-panel.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FourthArbitratorPanelComponent implements OnChanges {
  /** مثل: /appreciation/general/applications */
  @Input() basePath = '';
  @Input() applicationId: string | null = null;
  @Input() application: any = null;
  @Input() judgeOptions: JudgeOptionLike[] = [];
  @Input() awardClosed = false;
  @Input() canAssign = false;

  @Output() assigned = new EventEmitter<void>();

  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  status: FourthStatusPayload | null = null;
  loading = false;
  error: string | null = null;

  showModal = false;
  selectedJudgeId: string | null = null;
  reason = '';
  search = '';
  saving = false;
  modalError: string | null = null;

  private loadedSignature = '';

  ngOnChanges(changes: SimpleChanges): void {
    const relevant =
      changes['application'] ||
      changes['applicationId'] ||
      changes['canAssign'];
    if (!relevant) return;

    // ⚠️ مسار حالة المحكّم الرابع مخصص للإدارة (أدمن / رئيس لجنة) فقط.
    // طلبه لأي دور آخر (محكّم / متقدّم) يرجّع 403 ويُحوّل الصفحة كلها
    // إلى صفحة الخطأ، فنتجنّب إرساله أصلًا.
    if (!this.canAssign) {
      this.status = null;
      this.error = null;
      this.loading = false;
      this.loadedSignature = '';
      return;
    }

    const signature = this.signature();
    if (signature !== this.loadedSignature) {
      this.loadedSignature = signature;
      this.load();
    }
  }

  private signature(): string {
    const fourth = this.app?.fourthArbitrator;
    return [
      this.applicationId || '',
      fourth?.status || '',
      fourth?.judgeId || '',
      (this.app?.judgeProgress || []).length,
    ].join('|');
  }

  private get app(): any {
    return this.application || null;
  }

  get fourthInfo(): FourthStatusPayload['fourthArbitrator'] {
    return this.status?.fourthArbitrator ?? this.app?.fourthArbitrator ?? null;
  }

  get fourthJudgeId(): string {
    return String(this.fourthInfo?.judgeId || '');
  }

  get isActive(): boolean {
    return this.fourthInfo?.status === 'active' && !!this.fourthJudgeId;
  }

  get finishedCount(): number {
    return this.status?.finishedJudgeIds?.length ?? 0;
  }

  get requiredCount(): number {
    return 3;
  }

  get available(): boolean {
    return !!this.status?.eligible && !this.isActive;
  }

  get reasons(): string[] {
    return (this.status?.reasons || []).map((r) => r.message || r.code);
  }

  get statusLabel(): string {
    if (this.isActive) return 'مفعّل';
    if (this.loading) return 'جارٍ الفحص…';
    if (this.available) return 'متاح الآن';
    return 'غير متاح بعد';
  }

  get canOpenAssign(): boolean {
    return this.available && this.awardClosed && this.canAssign;
  }

  get applicantId(): string {
    const applicant = this.app?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'string' ? applicant : String(applicant._id || '');
  }

  /** المحكّمون الأساسيون فقط (بدون صاحب الطلب وبدون الرابع). */
  get primaryJudgeIds(): string[] {
    const progress = Array.isArray(this.app?.judgeProgress) ? this.app.judgeProgress : [];
    const fromProgress: string[] = (progress as any[])
      .filter((p: any) => (p?.slot || 'primary') !== 'fourth')
      .map((p: any) => String(p?.judgeId?._id || p?.judgeId || ''))
      .filter((id: string) => !!id);
    if (fromProgress.length) return Array.from(new Set<string>(fromProgress));
    return (this.app?.judgmentIds || [])
      .map((j: any) => String(j?._id || j || ''))
      .filter((id: string) => id && id !== this.fourthJudgeId);
  }

  get assignedJudgeName(): string {
    const id = this.fourthJudgeId;
    if (!id) return '—';
    const fromOptions = this.optionName(id);
    if (fromOptions) return fromOptions;
    const entry = (this.app?.judgmentIds || []).find(
      (j: any) => String(j?._id || j || '') === id,
    );
    return entry && typeof entry === 'object'
      ? entry.fullName || entry.email || 'محكّم'
      : 'محكّم';
  }

  get candidates(): JudgeOptionLike[] {
    const taken = new Set(this.primaryJudgeIds);
    const q = (this.search || '').trim().toLowerCase();
    return (this.judgeOptions || [])
      .filter((j) => this.optionId(j))
      .filter((j) => {
        const id = this.optionId(j);
        return id !== this.applicantId && id !== this.fourthJudgeId && !taken.has(id);
      })
      .filter((j) => {
        if (!q) return true;
        return [j.fullName, j.email, this.textOf(j.college), this.textOf(j.department), j.scientificDegree]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      });
  }

  optionId(j: JudgeOptionLike): string {
    return String(j?.id || j?._id || '');
  }

  optionName(id: string): string {
    const found = (this.judgeOptions || []).find((j) => this.optionId(j) === id);
    return found?.fullName || '';
  }

  optionMeta(j: JudgeOptionLike): string {
    const college = this.textOf(j.college);
    const department = this.textOf(j.department);
    return [j.scientificDegree, college && department ? `${college} — ${department}` : college || department]
      .filter(Boolean)
      .join(' • ');
  }

  private textOf(value: any): string {
    if (!value) return '';
    return typeof value === 'string' ? value : value.title || value.name || '';
  }

  load(): void {
    if (!this.canAssign || !this.basePath || !this.applicationId) return;
    this.loading = true;
    this.error = null;
    this.http
      .get<{ success: boolean; data: FourthStatusPayload }>(
        `${environment.apiUrl}${this.basePath}/${this.applicationId}/fourth-arbitrator`,
      )
      .subscribe({
        next: (res) => {
          this.status = res?.data ?? null;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.status = null;
          this.loading = false;
          this.error = this.messageOf(err, 'فشل تحميل حالة المحكّم الرابع');
          this.cdr.markForCheck();
        },
      });
  }

  openModal(): void {
    if (!this.canOpenAssign) return;
    this.selectedJudgeId = null;
    this.reason = '';
    this.search = '';
    this.modalError = null;
    this.showModal = true;
    this.cdr.markForCheck();
  }

  closeModal(): void {
    this.showModal = false;
    this.saving = false;
    this.modalError = null;
  }

  select(id: string): void {
    this.selectedJudgeId = id;
    this.modalError = null;
    this.cdr.markForCheck();
  }

  save(): void {
    if (!this.applicationId || !this.selectedJudgeId || this.saving) return;
    this.saving = true;
    this.modalError = null;
    this.http
      .post(
        `${environment.apiUrl}${this.basePath}/${this.applicationId}/fourth-arbitrator`,
        { judgeId: this.selectedJudgeId, reason: this.reason.trim() || undefined },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .subscribe({
        next: () => {
          this.closeModal();
          this.assigned.emit();
          this.load();
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.saving = false;
          this.modalError = this.messageOf(err, 'فشل تعيين المحكّم الرابع');
          this.cdr.markForCheck();
        },
      });
  }

  private messageOf(err: any, fallback: string): string {
    const body = err?.error || {};
    const reasons = (body.reasons || [])
      .map((r: FourthReason) => r?.message)
      .filter(Boolean)
      .join(' ');
    return reasons || body.message || fallback;
  }
}
