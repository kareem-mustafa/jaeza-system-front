import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AWARD_COUNTDOWN_CONFIG, awardCountdownText } from './award-card.config';

/**
 * كارت جائزة فرعية (التقديم مفتوح/مغلق) — بياناته محسوبة في الأب كما هي حاليًا
 * وتُمرَّر عبر Inputs، والدخول للجائزة يخرج عبر Output ليبقى الـ route في الأب.
 */
@Component({
  selector: 'app-award-card',
  templateUrl: './award-card.component.html',
  styleUrls: ['./award-card.component.css'],
})
export class AwardCardComponent {
  @Input() award: any = null;
  @Input() animationDelayMs = 0;

  @Input() statusClass = '';
  @Input() statusLabel = '';
  @Input() typeTitle: string | null = null;
  @Input() categoryTitle: string | null = null;
  @Input() startDateLabel = '-';
  @Input() endDateLabel = '-';

  /** العدد المتبقي محسوبًا مرة واحدة في الأب (null = لا عدّاد). */
  @Input() daysRemaining: number | null = null;
  @Input() canEnter = false;

  @Input() eligibilityBlocked = false;
  @Input() eligibilityMessage: string | null = null;
  @Input() eligibilityHint: string | null = null;

  @Input() enterDisabled = false;
  @Input() enterIcon = '';
  @Input() enterLabel = '';

  @Output() enter = new EventEmitter<string>();

  get countdownText(): string {
    return this.daysRemaining === null ? '' : awardCountdownText(this.daysRemaining);
  }

  get countdownWarning(): boolean {
    return this.daysRemaining !== null && this.daysRemaining <= AWARD_COUNTDOWN_CONFIG.warningThresholdDays;
  }

  get countdownDanger(): boolean {
    return this.daysRemaining !== null && this.daysRemaining <= AWARD_COUNTDOWN_CONFIG.dangerThresholdDays;
  }
}
