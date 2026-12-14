import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import { AuditLogRow } from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { formatDdMmYyyyTime } from '../../core/utils/date-input';

@Component({
  selector: 'app-exception-application-history',
  templateUrl: './exception-application-history.component.html',
  styleUrls: ['./exception-application-history.component.css'],
})
export class ExceptionApplicationHistoryComponent implements OnInit, OnDestroy {
  rows: AuditLogRow[] = [];
  isLoading = false;
  applicationId = '';
  applicantName = '';
  referenceCode = '';
  prizeTitle = '';
  sectorTitle = '';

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
    if (this.applicationId) {
      this.loadHistory();
      this.loadApplicationMeta();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** أحدث تعديل زمنيًا من الصفوف (التسلسل الراجع من الباك مش مضمون الاتجاه). */
  get latestRow(): AuditLogRow | null {
    if (!this.rows.length) return null;
    return [...this.rows].sort((a, b) =>
      String(b.at || b.createdAt || '').localeCompare(String(a.at || a.createdAt || '')),
    )[0];
  }

  get lastChangeLabel(): string {
    const row = this.latestRow;
    return row ? formatDdMmYyyyTime(row.at || row.createdAt) : '—';
  }

  get lastActorName(): string {
    const row = this.latestRow;
    return row?.actor?.fullName || row?.actor?.email || '—';
  }

  /** اسم المتقدم وكود الطلب من قائمة الطلبات الموجودة (نفس خدمة الاستثناءات). */
  private loadApplicationMeta(): void {
    this.exceptionsService
      .getApplications({ limit: 200 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const item = (res.data || []).find((a) => a.applicationId === this.applicationId);
          if (item) {
            this.applicantName = item.applicant?.fullName || '';
            this.referenceCode = item.referenceCode || '';
            this.prizeTitle = item.prize?.title || '';
            this.sectorTitle = item.sector?.title || '';
          }
        },
        error: () => {},
      });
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
