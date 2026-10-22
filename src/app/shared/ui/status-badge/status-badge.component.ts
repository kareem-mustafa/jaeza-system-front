import { Component, Input } from '@angular/core';

export type StatusBadgeTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'purple';

/**
 * Badge للحالة.
 *
 * الحالة مش بتتفرق باللون بس: كل badge ليها أيقونة + نص صريح،
 * فبتتفهم من غير ما يعتمد على الإدراك اللوني.
 */
@Component({
  selector: 'app-status-badge',
  templateUrl: './status-badge.component.html',
  styleUrls: ['./status-badge.component.css'],
})
export class StatusBadgeComponent {
  /** النص اللي يظهر. */
  @Input() label = '';

  /** نبرة الـbadge. */
  @Input() tone: StatusBadgeTone = 'neutral';

  /** أيقونة Font Awesome (من غير fa-). */
  @Input() icon = '';

  /** badge صغير. */
  @Input() size: 'sm' | 'md' = 'md';

  get iconClass(): string {
    return this.icon ? `fa-solid fa-${this.icon}` : '';
  }
}
