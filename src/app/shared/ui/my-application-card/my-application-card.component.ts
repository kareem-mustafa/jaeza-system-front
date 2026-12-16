import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  MY_APPLICATION_PRIMARY_ACTIONS,
  MY_APPLICATION_STATUS_CONFIG,
} from './my-application-status.config';

export interface MyApplicationCardNote {
  author: string;
  dateLabel: string | null;
  body: string;
}

export interface MyApplicationCardNotice {
  tone: string;
  icon: string;
  text: string;
}

export interface MyApplicationCardGrievance {
  statusLabel: string;
  reason: string | null;
  dateLabel: string | null;
}

/**
 * كارت «طلباتي» الموحّد للنسخ السبع (يخدم المتقدم والمحكّم معًا بصفتهما صاحبَي الطلب).
 * البيانات والشروط المحسوبة تأتي من الأب (بدوالِه الحالية) عبر Inputs،
 * والأفعال تخرج عبر Outputs ليبقى التنقل والـ routes في الأب كما هي حرفيًا.
 * الحقول الفارغة تُخفى كما كان: الكلية/الدرجة وآخر تحديث لا يظهران عند الفراغ.
 */
@Component({
  selector: 'app-my-application-card',
  templateUrl: './my-application-card.component.html',
  styleUrls: ['./my-application-card.component.css'],
})
export class MyApplicationCardComponent {
  /** كائن الطلب كما يأتي من الـ API (بنية مشتركة بين الأنواع). */
  @Input() application: any = null;
  /** منطقة الدور: applicant | judge — للتمرير/التوثيق فقط، التنقل يبقى في الأب. */
  @Input() roleArea: string | null = null;
  /** تجاوز نصوص حالات خاصة بنوع الجائزة (مثال: النشر العلمي finished = «مكتمل»). */
  @Input() statusLabelsOverride: Partial<Record<string, string>> | null = null;

  @Input() awardTitle = '';
  @Input() applicantAffiliation = '';
  @Input() createdAtLabel = '-';
  @Input() updatedAtLabel: string | null = null;

  @Input() notes: MyApplicationCardNote[] = [];
  @Input() hasNote = false;
  @Input() noteOpen = false;

  @Input() deleting = false;
  @Input() navigating = false;
  @Input() isAwardClosed = false;

  /** لافتة حالة جاهزة من الأب (noticeFor) — للإنساني والنشر العلمي. */
  @Input() notice: MyApplicationCardNotice | null = null;
  /** نص لافتة إغلاق الجائزة لنسخة العلوم عند غياب notice. */
  @Input() closedBannerText: string | null = null;

  /** سلوك زر «معلّق»: تعديل حقيقي (إنساني/نشر علمي) أو عرض فقط (قطاع العلوم). */
  @Input() pendingMode: 'edit' | 'view' = 'edit';
  /** إظهار زر التعديل لحالة غير المسودة — يحسبه الأب بدالته الحالية. */
  @Input() showEditAction = false;
  /** تعطيل الزر الأساسي — يحسبه الأب بشروطه الحالية (إغلاق/تحكيم/تنقل…). */
  @Input() primaryDisabled = false;
  /** عنوان غلاف الزر الأساسي (tooltip) كما كان في كل أب. */
  @Input() primaryTitle = '';

  /** صندوق التظلم داخل الكارت — للنشر العلمي فقط. */
  @Input() grievanceBox: MyApplicationCardGrievance | null = null;
  @Input() canSubmitGrievance = false;

  /** الزر الأساسي في حالتي المسودة والتعديل الحقيقي (التنقل في الأب). */
  @Output() primaryAction = new EventEmitter<void>();
  @Output() detailsAction = new EventEmitter<void>();
  @Output() deleteAction = new EventEmitter<void>();
  @Output() grievanceAction = new EventEmitter<Event>();
  @Output() noteToggled = new EventEmitter<Event>();

  readonly primaryActions = MY_APPLICATION_PRIMARY_ACTIONS;

  get status(): string {
    return this.application?.status ?? '';
  }

  get statusConfig() {
    const base = MY_APPLICATION_STATUS_CONFIG[this.status];
    const override = this.statusLabelsOverride?.[this.status];
    return {
      label: override ?? base?.label ?? this.status,
      background: base?.background ?? '#eef1f6',
      color: base?.color ?? '#52617a',
    };
  }

  get isDraft(): boolean {
    return this.status === 'draft';
  }

  /** الزر الأساسي المعروض: استكمال / تعديل / عرض الطلب (معلّق في قطاع العلوم) / عرض التفاصيل. */
  get primaryButton() {
    if (this.isDraft) return this.primaryActions.continueDraft;
    if (this.showEditAction) return this.primaryActions.edit;
    if (this.status === 'pending' && this.pendingMode === 'view') return this.primaryActions.viewPending;
    return this.primaryActions.view;
  }

  get deleteTitle(): string {
    if (this.deleting) return 'جارٍ حذف المسودة...';
    return this.isAwardClosed ? 'لا يمكن حذف المسودة لأن باب التقديم مغلق حالياً.' : 'حذف المسودة';
  }

  trackNote(index: number): number {
    return index;
  }
}
