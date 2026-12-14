import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { ExceptionsCounts } from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-exceptions-landing',
  templateUrl: './exceptions-landing.component.html',
  styleUrls: ['./exceptions-landing.component.css'],
})
export class ExceptionsLandingComponent implements OnInit, OnDestroy {
  counts: ExceptionsCounts = { eligibility: 0, evaluations: 0, notes: 0, applications: 0 };
  isLoading = false;
  basePath = '/admin/exceptions';

  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private exceptionsService: ExceptionsService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.loadCounts();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get eligibilityCount(): number {
    return this.counts.byState?.eligibility?.total ?? this.counts.eligibility ?? 0;
  }

  /** كروت الهبوط تعرض الإجمالي الكلي لكل نوع، لا المعدَّل فقط. */
  get evaluationsCount(): number {
    return this.counts.byState?.evaluations?.total ?? this.counts.evaluations ?? 0;
  }

  get applicationsCount(): number {
    return this.counts.byState?.applications?.total ?? this.counts.applications ?? 0;
  }

  private loadCounts(): void {
    this.isLoading = true;
    this.exceptionsService
      .getCounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.counts = res.data || this.counts;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          console.error(getComponentErrorMessage(err, 'exceptions landing counts'));
        },
      });
  }
}
