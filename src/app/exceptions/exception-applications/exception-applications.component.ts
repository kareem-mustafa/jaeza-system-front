import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import { ExceptionApplicationOption } from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { inject } from '@angular/core';

@Component({
  selector: 'app-exception-applications',
  templateUrl: './exception-applications.component.html',
  styleUrls: ['./exception-applications.component.css'],
})
export class ExceptionApplicationsComponent implements OnInit, OnDestroy {
  applications: ExceptionApplicationOption[] = [];
  isLoading = false;
  searchTerm = '';

  basePath = '/admin/exceptions';
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private exceptionsService: ExceptionsService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  get hasFilters(): boolean {
    return !!this.searchTerm;
  }

  loadApplications(): void {
    this.isLoading = true;
    this.exceptionsService
      .getApplications({ search: this.searchTerm.trim() || undefined })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.applications = res.data || [];
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الطلبات'));
        },
      });
  }

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadApplications(), 350);
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.loadApplications();
  }

  openHistory(item: ExceptionApplicationOption, event?: MouseEvent): void {
    if (event && (event.target as HTMLElement).closest('button')) return;
    this.router.navigate([`${this.basePath}/applications/${item.applicationId}`]);
  }

  trackByApplicationId(_index: number, item: ExceptionApplicationOption): string {
    return item.applicationId;
  }
}
