import { Component, EventEmitter, Input, Output } from '@angular/core';
import { JUDGE_APPLICATION_CARD_ACTIONS } from './judge-application-card.config';

export interface JudgeApplicationCardNote {
  author: string;
  dateLabel: string | null;
  body: string;
}

/**
 * كارت طلب في قوائم المحكّم (تم التقييم / لم يبدأ التحكيم…) — موحّد للنسخ السبع.
 * حالة الزر الأساسي ونصه يأتيان من الأب بدوالِه الحالية (`judgeActionLabel` إلخ).
 */
@Component({
  selector: 'app-judge-application-card',
  templateUrl: './judge-application-card.component.html',
  styleUrls: ['./judge-application-card.component.css'],
})
export class JudgeApplicationCardComponent {
  @Input() application: any = null;

  @Input() statusLabel = '';
  @Input() applicantName = '';
  @Input() applicantEmail: string | null = null;
  @Input() awardTitle = '';
  @Input() sectorLabel: string | null = null;
  @Input() applicantAffiliation = '';
  @Input() createdAtLabel = '-';
  @Input() updatedAtLabel: string | null = null;

  @Input() notes: JudgeApplicationCardNote[] = [];
  @Input() hasNote = false;
  @Input() noteOpen = false;

  @Input() updating = false;
  @Input() primaryDisabled = false;
  @Input() primaryLabel: string = JUDGE_APPLICATION_CARD_ACTIONS.defaultJudgeLabel;
  @Input() primaryTitle = '';
  @Input() primaryAriaLabel = '';

  @Output() judgeApplication = new EventEmitter<void>();
  @Output() viewDetails = new EventEmitter<void>();
  @Output() noteToggled = new EventEmitter<Event>();

  readonly actions = JUDGE_APPLICATION_CARD_ACTIONS;

  get status(): string {
    return this.application?.status ?? '';
  }

  get primaryIcon(): string {
    return this.updating ? this.actions.judge.spinningIcon : this.actions.judge.icon;
  }

  trackNote(index: number): number {
    return index;
  }
}
