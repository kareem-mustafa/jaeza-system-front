import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';

interface JudgeOptionLike {
  id?: string;
  _id?: string;
  fullName?: string;
}

/**
 * لوحة المحكّم الرابع — مكوّن مشترك بين الجوائز الست.
 * الحالة تُقرأ من الطلب: `fourthJudgeEligible` للأهلية.
 * عند الأهلية تعرض قائمة اختيار يُعيَّن منها المحكّم الرابع مباشرة
 * (يُرسل للصفحة الأب فيضيفه رابعًا بعد المحكّمين الأساسيين)،
 * مع استبعاد المعيّنين أصلًا ومقدّم الطلب من القائمة.
 */
@Component({
  selector: 'app-fourth-judge-panel',
  templateUrl: './fourth-judge-panel.component.html',
  styleUrls: ['./fourth-judge-panel.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FourthJudgePanelComponent {
  @Input() applicationId: string | null = null;
  @Input() application: any = null;
  @Input() judgeOptions: JudgeOptionLike[] = [];
  @Input() awardClosed = false;
  @Input() canAssign = false;
  /** true = المحكّم الرابع عضو عادي في قائمة المحكّمين بعد التعيين. */
  @Input() fourthAsPrimary = false;
  /** true = اللوحة داخل مودال: بدون إطار/خلفية كارت وبدون ترويسة مكررة. */
  @Input() embedded = false;

  /** يُبث عند اختيار محكّم رابع والضغط على «تعيين المحكّم الرابع». */
  @Output() assignFourth = new EventEmitter<string>();

  selectedFourthJudgeId = '';

  private get app(): any {
    return this.application || null;
  }

  get fourthJudgeId(): string {
    const entry = (this.app?.judgeProgress || []).find(
      (item: any) => item?.slot === 'fourth',
    );
    const id = entry?.judgeId;
    return typeof id === 'object' ? String(id?._id || '') : String(id || '');
  }

  get isActive(): boolean {
    return !!this.fourthJudgeId;
  }

  get eligible(): boolean {
    return !!this.app?.fourthJudgeEligible;
  }

  get available(): boolean {
    return this.eligible && !this.isActive;
  }

  get requiredCount(): number {
    return 3;
  }

  get finishedCount(): number {
    const progress = Array.isArray(this.app?.judgeProgress)
      ? this.app.judgeProgress
      : [];
    return (progress as any[]).filter(
      (item) => (item?.slot || 'primary') === 'primary' && item?.status === 'finished',
    ).length;
  }

  get statusLabel(): string {
    if (this.isActive) return 'مفعّل';
    if (this.available) return 'متاح الآن';
    return 'غير متاح بعد';
  }

  /** أيقونة بادج الحالة — نفس أيقونات مودال المحكّم الرابع في التقدير العام. */
  get statusIconClass(): string {
    if (this.isActive) return 'fa-lock';
    if (this.available) return 'fa-circle-check';
    return 'fa-hourglass-half';
  }

  /** نسبة اكتمال المحكّمين الأساسيين لعرض شريط التقدّم. */
  get progressPercent(): number {
    if (!this.requiredCount) return 0;
    return Math.min(
      100,
      Math.round((this.finishedCount / this.requiredCount) * 100),
    );
  }

  /** ملحوظة الحالة أسفل اللوحة (تُحسب مرة واحدة بدل شروط متفرقة في القالب). */
  get footNote(): string {
    if (this.isActive && this.fourthAsPrimary) {
      return 'يُدار المحكّم الرابع من قائمة المحكّمين مثل أي محكّم، ويمكن إزالته منها.';
    }
    if (!this.eligible) return 'المحكّم الرابع غير متاح بعد لهذا الطلب.';
    if (this.available && this.canAssign && !this.awardClosed) {
      return 'يُتاح تعيين المحكّم الرابع بعد إغلاق باب التقديم على الجائزة.';
    }
    return '';
  }

  /** معرّف مقدّم الطلب — لا يظهر في قائمة المحكّم الرابع أبدًا. */
  get applicantId(): string {
    const applicant: any = this.app?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'object'
      ? String(applicant._id || applicant.id || '')
      : String(applicant);
  }

  private get assignedJudgeIds(): string[] {
    return (this.app?.judgmentIds || []).map((judge: any) =>
      String(judge?._id || judge?.id || judge || ''),
    );
  }

  /** مرشحو الرابع: كل المحكّمين عدا المعيّنين ومقدّم الطلب. */
  get fourthCandidates(): JudgeOptionLike[] {
    const assigned = new Set(this.assignedJudgeIds);
    const applicantId = this.applicantId;
    return (this.judgeOptions || []).filter((judge) => {
      const id = String(judge.id || judge._id || '');
      return !!id && !assigned.has(id) && id !== applicantId;
    });
  }

  /** إظهار قائمة التعيين: متاح الآن + صلاحية تعيين + الجائزة مقفولة. */
  get canPickFourth(): boolean {
    return this.available && this.canAssign && this.awardClosed;
  }

  assignFourthJudge(): void {
    const id = String(this.selectedFourthJudgeId || '');
    if (!id || !this.canPickFourth) return;
    if (id === this.applicantId || this.assignedJudgeIds.includes(id)) return;
    this.assignFourth.emit(id);
    this.selectedFourthJudgeId = '';
  }

  get assignedJudgeName(): string {
    const id = this.fourthJudgeId;
    if (!id) return '—';
    const fromOptions = (this.judgeOptions || []).find(
      (judge) => String(judge.id || judge._id || '') === id,
    );
    if (fromOptions?.fullName) return fromOptions.fullName;
    const assigned = (this.app?.judgmentIds || []).find(
      (judge: any) => String(judge?._id || judge || '') === id,
    );
    return assigned && typeof assigned === 'object'
      ? assigned.fullName || assigned.email || 'محكّم'
      : 'محكّم';
  }
}
