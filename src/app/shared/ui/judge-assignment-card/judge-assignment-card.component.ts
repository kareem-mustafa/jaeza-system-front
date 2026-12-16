import { Component, EventEmitter, Input, Output } from '@angular/core';
import { JUDGE_ASSIGNMENT_CARD_ACTIONS } from './judge-assignment-card.config';

export interface JudgeAssignmentCardNote {
  author: string;
  dateLabel: string | null;
  body: string;
}

/**
 * كارت طلب في قوائم تعيين المحكّمين (الإدارة/المشرف/رئيس اللجنة) — موحّد للنسخ السبع.
 * نافذة تعيين المحكمين نفسها تبقى في مكوّن الصفحة الأب كما هي؛ هذا المكوّن للكارت فقط.
 * الاختلافات المقصودة (النشر العلمي: كارت قابل للنقر ووضع محكّم) تمر عبر Inputs.
 */
@Component({
  selector: 'app-judge-assignment-card',
  templateUrl: './judge-assignment-card.component.html',
  styleUrls: ['./judge-assignment-card.component.css'],
})
export class JudgeAssignmentCardComponent {
  @Input() application: any = null;
  /** كلاس الدور على الكارت: role--head | role--judge | role--admin | '' */
  @Input() roleClass = '';
  /** الكارت كله قابل للنقر للتفاصيل (النشر العلمي فقط). */
  @Input() clickable = false;

  @Input() statusLabel = '';
  /** النشر العلمي يعرض شارة الحالة بمكوّن status-badge بدل الشارة النصية. */
  @Input() useStatusBadge = false;
  @Input() badgeTone: any = 'neutral';

  @Input() applicantName = '';
  @Input() applicantEmail = '';
  @Input() awardTitle = '';
  /** سطر القطاع أسفل اسم الجائزة — لنسخة العلوم والإنسانية. */
  @Input() sectorLabel: string | null = null;
  @Input() applicantAffiliation = '';
  @Input() createdAtLabel = '-';
  @Input() updatedAtLabel: string | null = null;

  @Input() note: JudgeAssignmentCardNote | null = null;
  @Input() hasNote = false;
  @Input() noteOpen = false;

  /** وضع المحكّم في النشر العلمي (بدء التحكيم + رفع التقرير الموقّع). */
  @Input() judgeRoleMode = false;
  @Input() updatingStatus = false;
  /** نصا زري المدير: التعيين والعرض (تختلف بين النشر العلمي وبقية القوائم). */
  @Input() assignLabel: string = JUDGE_ASSIGNMENT_CARD_ACTIONS.assignJudges.label;
  @Input() viewLabel: string = JUDGE_ASSIGNMENT_CARD_ACTIONS.viewShort.label;
  @Input() assignTitle = 'تعيين المحكمين على هذا الطلب';
  @Input() viewTitle = 'عرض تفاصيل الطلب كاملة';

  @Input() showDelete = false;
  @Input() deleting = false;

  @Output() assignJudges = new EventEmitter<void>();
  @Output() startReview = new EventEmitter<void>();
  @Output() viewDetails = new EventEmitter<void>();
  @Output() deleteRequest = new EventEmitter<void>();
  @Output() cardClicked = new EventEmitter<void>();
  @Output() noteToggled = new EventEmitter<Event>();

  readonly actions = JUDGE_ASSIGNMENT_CARD_ACTIONS;

  get status(): string {
    return this.application?.status ?? '';
  }

  onArticleClick(): void {
    if (this.clickable) this.cardClicked.emit();
  }

  /** في الكارت القابل للنقر تُوقف أزرار الإجراءات انتقال النقر للكارت كما كان. */
  onActionsClick(event: Event): void {
    if (this.clickable) event.stopPropagation();
  }
}
