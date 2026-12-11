import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';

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
export class StepperComponent implements OnChanges, AfterViewInit {
  @Input() steps: StepperStep[] = [];
  @Input() current = 1;
  @Input() readonly = false;
  /**
   * آخر خطوة يمكن الوصول إليها. أي خطوة بعدها تكون مقفولة بصريًا وغير قابلة
   * للنقر حتى تكتمل شروط الخطوات السابقة.
   */
  @Input() maxReachable = Number.POSITIVE_INFINITY;
  @Input() ariaLabel = 'خطوات النموذج';

  @Output() stepChange = new EventEmitter<number>();

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['current'] || changes['steps']) {
      this.scrollActiveIntoView();
    }
  }

  ngAfterViewInit(): void {
    this.scrollActiveIntoView();
  }

  isReachable(step: StepperStep): boolean {
    return step.num <= Math.max(this.maxReachable, this.current);
  }

  isLocked(step: StepperStep): boolean {
    return !this.isReachable(step);
  }

  goTo(step: StepperStep): void {
    if (this.readonly || this.current === step.num || !this.isReachable(step)) {
      return;
    }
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
        if (!this.isReachable(next)) return;
        this.goTo(next);
        const target = this.host.nativeElement.querySelector<HTMLElement>(
          `[data-step="${next.num}"]`,
        );
        target?.focus();
      }
    }
  }

  /** يُمرِّر شريط الخطوات أفقيًا حتى تظهر الخطوة النشطة كاملة. */
  private scrollActiveIntoView(): void {
    if (typeof requestAnimationFrame !== 'function') return;

    requestAnimationFrame(() => {
      const list = this.host.nativeElement.querySelector<HTMLElement>(
        '.app-stepper__list',
      );
      const active = this.host.nativeElement.querySelector<HTMLElement>(
        `[data-step="${this.current}"]`,
      );
      if (!list || !active) return;
      if (list.scrollWidth <= list.clientWidth + 4) return;

      const listRect = list.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const margin = 12;

      if (
        activeRect.left < listRect.left + margin ||
        activeRect.right > listRect.right - margin
      ) {
        const offset =
          activeRect.left -
          listRect.left -
          (listRect.width - activeRect.width) / 2;
        list.scrollBy({ left: offset, behavior: 'smooth' });
      }
    });
  }
}
