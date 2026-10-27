import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  HostBinding,
  Input,
  Output,
  inject,
} from '@angular/core';

import { Report } from '../../../core/models/reports';
import { ReportsService } from '../../../core/services/reports.service';
import { NotificationService } from '../../../core/services/notification.service';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

/** نفس حد حجم الملف في `back-end/utils/multer.js` (20MB) */
const MAX_FILE_SIZE = 20 * 1024 * 1024;

/**
 * ✅ زر "رفع التقرير الموقّع" — بعد إمضاء التقرير يُحمّل كـ PDF.
 *
 * يُخزّن في الباك عن طريق `POST /api/reports/application/:applicationId`
 * كسجل Report من نوع `fileType: "upload"` (موجود في
 * `back-end/controller/global/reports.js`).
 *
 * الاستخدام:
 *   <app-upload-signed-report
 *     variant="icon"
 *     [applicationId]="getApplicationId(report)"
 *     (uploaded)="loadReports()">
 *   </app-upload-signed-report>
 *
 * المظهر الأساسي للزر قابل للضبط من الـhost classes إذا احتاجت الصفحة لتطابق
 * أزرارها (مثل `.action-btn` / `.btn-view-details`)، وكل الستايل الأساسي
 * معرّف داخل المكوّن.
 */
@Component({
  selector: 'app-upload-signed-report',
  templateUrl: './upload-signed-report.component.html',
  styleUrls: ['./upload-signed-report.component.css'],
})
export class UploadSignedReportComponent {
  /** الطلب الذي سيُربط به التقرير الموقّع */
  @Input() applicationId: string | null | undefined = null;

  /**
   * 'icon'  → زر مربع صغير (داخل صفوف جداول التقارير)
   * 'button' → زر بالنص (بجوار "عرض التقرير" / "بدء التحكيم")
   */
  @Input() variant: 'icon' | 'button' = 'button';

  @Input() label = 'رفع التقرير الموقّع';
  @Input() icon = 'fa-file-signature';

  /** يُقدّم بعد نجاح الرفع بالسجل Report الذي رجعه الباك */
  @Output() uploaded = new EventEmitter<Report>();

  @HostBinding('class.upload-variant-icon')
  get isIconVariant(): boolean {
    return this.variant === 'icon';
  }

  @HostBinding('class.upload-variant-button')
  get isButtonVariant(): boolean {
    return this.variant === 'button';
  }

  uploading = false;

  private readonly reportsService = inject(ReportsService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    // reset كي يعيد اختيار نفس الملف تفعيل الـ(change)
    input.value = '';

    if (!file || !this.applicationId) return;

    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      this.notificationService.showWarning(
        'يجب أن يكون التقرير الموقّع بصيغة PDF'
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      this.notificationService.showWarning('حجم الملف يتجاوز 20 ميجابايت');
      return;
    }

    this.uploading = true;
    this.cdr.markForCheck();

    (this.reportsService.uploadSignedReport(this.applicationId, file) as any).subscribe({
      next: (res: any) => {
        this.uploading = false;
        this.notificationService.showSuccess(
          String(res?.message || 'تم رفع التقرير الموقّع بنجاح')
        );
        if (res?.data) this.uploaded.emit(res.data);
        this.cdr.markForCheck();
      },
      error: (err: unknown) => {
        this.uploading = false;
        this.notificationService.showError(
          getComponentErrorMessage(err, 'تعذّر رفع التقرير الموقّع')
        );
        this.cdr.markForCheck();
      },
    });
  }
}
