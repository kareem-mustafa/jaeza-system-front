import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface StepperStep {
  num: number;
  label: string;
  icon?: string;
}

@Component({
  selector: 'app-stepper',
  templateUrl: './stepper.component.html',
  styleUrls: ['./stepper.component.css'],
})
export class StepperComponent {
  @Input() steps: StepperStep[] = [];
  @Input() current = 1;
  @Input() readonly = false;
  @Input() ariaLabel = 'خطوات النموذج';

  @Output() stepChange = new EventEmitter<number>();

  goTo(step: StepperStep): void {
    if (this.readonly || this.current === step.num) return;
    this.stepChange.emit(step.num);
  }

  onKeydown(event: KeyboardEvent, step: StepperStep): void {
    if (this.readonly) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.goTo(step);
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const dir = event.key === 'ArrowLeft' ? 1 : -1;
      const index = this.steps.findIndex((item) => item.num === step.num);
      const next = this.steps[index + dir];

      if (next) {
        event.preventDefault();
        this.goTo(next);
        const target = (event.currentTarget as HTMLElement)
          .parentElement?.parentElement?.querySelector<HTMLElement>(
            `[data-step="${next.num}"]`
          );
        target?.focus();
      }
    }
  }
}
