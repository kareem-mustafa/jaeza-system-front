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

/** نفس حد حجم الملف في `back-end/utils/multer.js` (20MB) */
const MAX_FILE_SIZE = 20 * 1024 * 1024;

/**
 * ✅ زر "رفع التقرير الموقّع" — بعد إمضاء التقرير بيتحمّل كـ PDF.
 *
 * بيتخزن في الباك عن طريق `POST /api/reports/application/:applicationId`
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
 * المظهر الأساسي للزر مت-control من الـhost classes لو الصفحة محتاجة تطابق
 * أزرارها (زي `.action-btn` / `.btn-view-details`)، وكل الستايل الأساسي
 * متعرّف جوه المكوّن.
 */
@Component({
  selector: 'app-upload-signed-report',
  templateUrl: './upload-signed-report.component.html',
  styleUrls: ['./upload-signed-report.component.css'],
})
export class UploadSignedReportComponent {
  /** الطلب اللي هيتربط بيه التقرير الموقّع */
  @Input() applicationId: string | null | undefined = null;

  /**
   * 'icon'  → زر مربع صغير (جوه صفوف جداول التقارير)
   * 'button' → زر بالنص (بجوار "عرض التقرير" / "بدء التحكيم")
   */
  @Input() variant: 'icon' | 'button' = 'button';

  @Input() label = 'رفع التقرير الموقّع';
  @Input() icon = 'fa-file-signature';

  /** بيتطلق بعد نجاح الرفع بالسجل Report اللي رجعه الباك */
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
    // reset عشان اختيار نفس الملف تاني يعيد تفعيل الـ(change)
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
        (this.notificationService as any).showSuccess(
          String(res?.message || 'تم رفع التقرير الموقّع بنجاح')
        );
        if (res?.data) this.uploaded.emit(res.data);
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.uploading = false;
        let msg: any = err;
        if (err && typeof err === 'object') {
          if ('error' in err) msg = (err as any).error;
          else if ('message' in err) msg = (err as any).message;
        } else {
          msg = err;
        }
        (this.notificationService as any).showError(msg);
        this.cdr.markForCheck();
      },
    });
  }
}
