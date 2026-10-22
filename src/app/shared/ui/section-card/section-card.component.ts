import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-section-card',
  templateUrl: './section-card.component.html',
  styleUrls: ['./section-card.component.css'],
})
export class SectionCardComponent {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() icon = '';
  @Input() count: number | string | null = null;
  @Input() padded = true;
  @Input() compact = false;
  @Input() headingId = '';

  get hasHeader(): boolean {
    return !!this.title;
  }

  get iconClass(): string {
    return this.icon ? `fa-solid ${this.icon}` : '';
  }
}
