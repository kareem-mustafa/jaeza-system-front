import { Component, Input, inject } from '@angular/core';
import { Router } from '@angular/router';

import { Application } from '../../core/models/scientificPublishingFiles';
import { UserRole } from '../../core/models/auth';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { NotificationService } from '../../core/services/notification.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';


@Component({
  selector: 'app-grievance-submit',
  templateUrl: './grievance-submit.component.html',
  styleUrls: ['./grievance-submit.component.css'],
})
export class GrievanceSubmitComponent {
  @Input({ required: true }) application!: Application;
  @Input() role: UserRole | null = null;

  /**
   * حالة الجائزة. لو متمررش، بنحاول نقراها من application.award (populated).
   */
  @Input() awardStatus: string | null = null;

  private readonly service = inject(ScientificPublishingService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);

  visible = false;
  submitting = false;
  reason = '';

  /** حالة الجائزة الفعلية: الـInput أولًا، وبعدها application.award لو populated */
  private get currentAwardStatus(): string | null {
    if (this.awardStatus) return this.awardStatus;

    const award = (this.application as any)?.award;
    return award && typeof award === 'object' ? award.status ?? null : null;
  }

  get canShow(): boolean {
    if (!this.application?._id) return false;

    const allowedRole =
      this.role === 'admin' ||
      this.role === 'supervisor' ||
      this.role === 'applicant';
    if (!allowedRole) return false;

    // الجائزة لازم تكون في فترة التظلم
    if (this.currentAwardStatus !== 'grievance') return false;

    return (
      this.application.status === 'evaluated' && !this.application.grievanceAt
    );
  }

  get trimmedReason(): string {
    return this.reason.trim();
  }

  get isValid(): boolean {
    const len = this.trimmedReason.length;
    return len >= 10 && len <= 1000;
  }

  get showLengthError(): boolean {
    return this.reason.length > 0 && this.trimmedReason.length < 10;
  }

  open(): void {
    this.reason = '';
    this.visible = true;
  }

  close(): void {
    if (!this.submitting) {
      this.visible = false;
    }
  }

  submit(): void {
    if (!this.isValid || this.submitting || !this.application?._id) return;

    this.submitting = true;
    this.service.submitGrievance(this.application._id, this.trimmedReason).subscribe({
      next: () => {
        this.submitting = false;
        this.visible = false;
        this.notificationService.showSuccess(
          'تم إرسال الاعتراض بنجاح — سيتم مراجعته'
        );
        this.router.navigate([this.grievancesRoute()]);
      },
      error: (err) => {
        this.submitting = false;
        const msg = getComponentErrorMessage(err, 'تعذر إرسال الاعتراض');
        this.notificationService.showError(msg, msg);
      },
    });
  }

  private grievancesRoute(): string {
    switch (this.role) {
      case 'admin':
        return '/admin/grievances';
      case 'supervisor':
        return '/supervisor/grievances';
      case 'applicant':
        return '/applicant/grievances';
      default:
        return '/';
    }
  }
}