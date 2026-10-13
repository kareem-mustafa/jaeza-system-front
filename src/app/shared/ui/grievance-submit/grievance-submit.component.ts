import { Component, Input, inject } from '@angular/core';
import { Router } from '@angular/router';

import { Application } from '../../../core/models/scientificPublishingFiles';
import { UserRole } from '../../../core/models/auth';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { NotificationService } from '../../../core/services/notification.service';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

interface AwardPageConfig {
  title: string;
  aliases: string[];
  fuzzyKeywords: string[];
  routeKey: string;
}

const AWARD_CONFIGS: Record<string, AwardPageConfig> = {
  'scientific-publishing': {
    title: 'جائزة مساهمة تكليف النشر العلمى',
    aliases: ['جائزة مساهمة تكليف النشر العلمى', 'جائزة مساهمة تكليف النشر العلمي', 'مساهمة تكليف النشر العلمى', 'مساهمة تكليف النشر العلمي'],
    fuzzyKeywords: ['النشر العلم', 'مساهمة'],
    routeKey: 'scientific-publishing',
  },
  appreciation: {
    title: 'جائزة الجامعة التقديرية',
    aliases: ['جائزة الجامعة التقديرية', 'جائزة التقديرية', 'التقديرية'],
    fuzzyKeywords: ['تقديرية'],
    routeKey: 'appreciation',
  },
  encouraging: {
    title: 'جائزة الجامعة التشجيعية',
    aliases: ['جائزة الجامعة التشجيعية', 'جائزة التشجيعية', 'التشجيعية'],
    fuzzyKeywords: ['تشجيعية'],
    routeKey: 'encouraging',
  },
  superiority: {
    title: 'جائزة الجامعة للتفوق',
    aliases: ['جائزة الجامعة للتفوق', 'جائزة التفوق', 'التفوق', 'جائزة الجامعة للتفوق العلمي'],
    fuzzyKeywords: ['تفوق'],
    routeKey: 'superiority',
  },
};

const DEFAULT_ROUTE_KEY = 'scientific-publishing';

@Component({
  selector: 'app-grievance-submit',
  templateUrl: './grievance-submit.component.html',
  styleUrls: ['./grievance-submit.component.css'],
})
export class GrievanceSubmitComponent {
  @Input({ required: true }) application!: Application;
  @Input() role: UserRole | null = null;

  private readonly service = inject(ScientificPublishingService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);

  visible = false;
  submitting = false;
  reason = '';

  private get currentAwardStatus(): string | null {
    if (this.awardStatus) return this.awardStatus;
    const award: any = (this.application as any)?.award;
    return award && typeof award === 'object' ? award.status ?? null : null;
  }

  @Input() awardStatus: string | null = null;

  get canShow(): boolean {
    if (!this.application?._id) return false;
    const allowedRole = this.role === 'admin' || this.role === 'supervisor' || this.role === 'applicant';
    if (!allowedRole) return false;
    const awardStatus = this.currentAwardStatus;
    if (awardStatus !== null && awardStatus !== 'grievance') return false;
    return this.application.status === 'evaluated' && !this.application.grievanceAt;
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
        (this.notificationService as any).showSuccess('تم إرسال التظلم بنجاح — سيتم مراجعته');
        this.router.navigate([this.grievancesRoute()]);
      },
      error: (err: any) => {
        this.submitting = false;
        const msg = getComponentErrorMessage(err, 'تعذر إرسال التظلم');
        (this.notificationService as any).showError(msg);
      },
    });
  }

  private grievancesRoute(): string {
    const prefix = this.role === 'admin' ? '/admin' : this.role === 'supervisor' ? '/supervisor' : this.role === 'applicant' ? '/applicant' : '';
    if (!prefix) return '/';
    const prizeKey = this.resolvePrizeKey();
    return `${prefix}/grievances/${prizeKey}`;
  }

  private resolvePrizeKey(): string {
    const award: any = (this.application as any)?.award;
    if (award && typeof award === 'object' && award.title) {
      const title = String(award.title).trim();
      for (const key of Object.keys(AWARD_CONFIGS)) {
        const cfg = AWARD_CONFIGS[key];
        if (title === cfg.title) return cfg.routeKey;
        if (cfg.aliases.includes(title)) return cfg.routeKey;
        if (cfg.fuzzyKeywords.every((k: string) => title.includes(k))) {
          return cfg.routeKey;
        }
      }
    }
    return DEFAULT_ROUTE_KEY;
  }
}