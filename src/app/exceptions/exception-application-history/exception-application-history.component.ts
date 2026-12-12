import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import { AuditLogRow } from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-exception-application-history',
  templateUrl: './exception-application-history.component.html',
  styleUrls: ['./exception-application-history.component.css'],
})
export class ExceptionApplicationHistoryComponent implements OnInit, OnDestroy {
  rows: AuditLogRow[] = [];
  isLoading = false;
  applicationId = '';

  basePath = '/admin/exceptions';
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private exceptionsService: ExceptionsService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.applicationId = this.route.snapshot.paramMap.get('id') || '';
    if (this.applicationId) this.loadHistory();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadHistory(): void {
    this.isLoading = true;
    this.exceptionsService
      .getHistory('application', this.applicationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isLoading = false;
          this.rows = res.data || [];
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل تعديلات الطلب'));
        },
      });
  }
}
