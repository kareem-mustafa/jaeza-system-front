import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { ReportsComponent } from './reports.component';
import { ReportsService } from '../../core/services/reports.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { PrizeService } from '../../core/services/prize.service';
import { AwardService } from '../../core/services/award.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { Report } from '../../core/models/reports';

/* ============================================================
   Fixtures — مستخدمون وتقارير لاختبار صلاحيات الأدوار الأربعة
   ============================================================ */

const ADMIN = { id: 'admin1', fullName: 'أدمن النظام', email: 'admin@uni.edu' };
const SUPERVISOR = { id: 'sup1', fullName: 'رئيس اللجنة', email: 'sup@uni.edu' };
const APPLICANT = { id: 'app1', fullName: 'سالم المتقدم', email: 'app@uni.edu' };
const JUDGE = { id: 'judge1', fullName: 'المحكم وليد', email: 'judge@uni.edu' };
const OTHER_JUDGE = { id: 'judge9', fullName: 'محكم آخر', email: 'other@uni.edu' };
const APPLICANT_2 = { id: 'app2', fullName: 'منى ثانية', email: 'app2@uni.edu' };

const appRef = (id: string, code: string) => ({ _id: id, referenceCode: code });

/** تقرير أصلي (مولّد) لمتقدم 1 — رفعه المشرف */
const G1: Partial<Report> = {
  _id: 'g1', fileType: 'generated',
  applicantId: { ...APPLICANT } as any,
  applicationId: appRef('a1', 'REF-1') as any,
  uploadedBy: { ...SUPERVISOR } as any,
  ownerRole: 'supervisor',
  filename: 'reports/g1.pdf',
};
/** تقرير أصلي لمتقدم 2 — رفعه المحكّم الحالي */
const G2: Partial<Report> = {
  _id: 'g2', fileType: 'generated',
  applicantId: { ...APPLICANT_2 } as any,
  applicationId: appRef('a2', 'REF-2') as any,
  uploadedBy: { ...JUDGE } as any,
  ownerRole: 'judge',
  filename: 'reports/g2.pdf',
};
/** تقرير أصلي لمتقدم 2 — رفعه محكّم آخر (يجب ألا يراه المحكّم الحالي) */
const G3: Partial<Report> = {
  _id: 'g3', fileType: 'generated',
  applicantId: { ...APPLICANT_2 } as any,
  applicationId: appRef('a2', 'REF-2') as any,
  uploadedBy: { ...OTHER_JUDGE } as any,
  ownerRole: 'judge',
  filename: 'reports/g3.pdf',
};
/** تقرير موقّع من رئيس اللجنة لطلب المتقدم 1 */
const S1: Partial<Report> = {
  _id: 's1', fileType: 'upload',
  applicantId: { ...APPLICANT } as any,
  applicationId: appRef('a1', 'REF-1') as any,
  uploadedBy: { ...SUPERVISOR } as any,
  ownerRole: 'supervisor',
  filename: 'reports/s1.pdf',
};
/** تقرير موقّع لطلب المتقدم 1 — رفعه المحكّم الحالي على طلب مسند إليه */
const S2: Partial<Report> = {
  _id: 's2', fileType: 'upload',
  applicantId: { ...APPLICANT } as any,
  applicationId: appRef('a1', 'REF-1') as any,
  uploadedBy: { ...JUDGE } as any,
  ownerRole: 'judge',
  filename: 'reports/s2.pdf',
};
/** تقرير موقّع رفعه محكّم على طلب المتقدم 1 — المتقدم لا يراه (النهائي من المشرف فقط) */
const S1_JUDGE: Partial<Report> = {
  _id: 's1-judge', fileType: 'upload',
  applicantId: { ...APPLICANT } as any,
  applicationId: appRef('a1', 'REF-1') as any,
  uploadedBy: { ...JUDGE } as any,
  ownerRole: 'judge',
  filename: 'reports/s1-judge.pdf',
};
/** تقرير مولّد على طلب المحكّم الحالي نفسه (كمتقدم) — لا يُرى الأصلي */
const G_OWN: Partial<Report> = {
  _id: 'g-own', fileType: 'generated',
  applicantId: { ...JUDGE } as any,
  applicationId: appRef('a3', 'REF-3') as any,
  uploadedBy: { ...SUPERVISOR } as any,
  ownerRole: 'supervisor',
  filename: 'reports/g-own.pdf',
};
/** التقرير الموقّع من رئيس اللجنة على طلب المحكّم الحالي نفسه (كمتقدم) */
const S_OWN: Partial<Report> = {
  _id: 's-own', fileType: 'upload',
  applicantId: { ...JUDGE } as any,
  applicationId: appRef('a3', 'REF-3') as any,
  uploadedBy: { ...SUPERVISOR } as any,
  ownerRole: 'supervisor',
  filename: 'reports/s-own.pdf',
};

const res = (data: Partial<Report>[], total = data.length) =>
  of({ success: true, data, total, page: 1, pages: 1 }) as any;

describe('ReportsComponent — صلاحيات الأدوار', () => {
  let fixture: ComponentFixture<ReportsComponent>;
  let component: ReportsComponent;
  let reportsService: jasmine.SpyObj<ReportsService>;

  function setup(roleArea: 'admin' | 'supervisor' | 'applicant' | 'judge', user: any, myReports = false) {
    reportsService = jasmine.createSpyObj('ReportsService', [
      'getAllReports', 'getReportsByUser', 'getReportsByJudge',
      'getReportsByApplication', 'getReportsByAward', 'deleteReportById',
    ]);

    TestBed.configureTestingModule({
      declarations: [ReportsComponent],
      imports: [FormsModule],
      providers: [
        { provide: ReportsService, useValue: reportsService },
        {
          provide: FileService,
          useValue: { fetchReportViewBlob: jasmine.createSpy(), downloadReport: jasmine.createSpy(), parseBlobError: async () => '' },
        },
        { provide: AttachmentPreviewService, useValue: { open: jasmine.createSpy() } },
        { provide: PrizeService, useValue: { getPrizes: () => of({ success: true, data: [] }) } },
        { provide: AwardService, useValue: { getAwards: () => of({ success: true, data: [] }) } },
        { provide: SelectedPrizeService, useValue: { selectedPrize$: of(null), getSelectedSector: () => null } },
        { provide: AuthService, useValue: { currentUser$: of(user), getCurrentUser: () => user } },
        { provide: NotificationService, useValue: { showError: jasmine.createSpy(), showSuccess: jasmine.createSpy(), showWarning: jasmine.createSpy() } },
        { provide: ConfirmationService, useValue: { confirmAction: async () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { roleArea, ...(myReports ? { myReports: true } : {}) } } } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    fixture = TestBed.createComponent(ReportsComponent);
    component = fixture.componentInstance;
  }

  it('ينشئ المكوّن', () => {
    setup('admin', null);
    reportsService.getAllReports.and.returnValue(res([G1, G2, G3, S1, S2]));
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  /* ─────────── الإدارة ─────────── */
  it('الإدارة ترى كل التقارير الأصلية والموقّعة مع أزرار الحذف والرفع', () => {
    setup('admin', null);
    reportsService.getAllReports.and.returnValue(res([G1, G2, G3, S1, S2]));
    fixture.detectChanges();

    expect(component.canSeeOriginals).toBeTrue();
    expect(component.canDeleteReports).toBeTrue();
    expect(component.canUploadSigned).toBeTrue();
    // الحد الأدنى لعدد صفوف الصفحة 10 — الخمسة كلهم في الصفحة الأولى
    expect(component.reports.length).toBe(5);
    expect(component.total).toBe(5);
    expect(reportsService.getAllReports).toHaveBeenCalled();

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.reports-table tbody tr').length).toBe(5);
    expect(el.textContent).toContain('مولّد آليًا');
    expect(el.textContent).toContain('موقّع مرفوع');
    expect(el.querySelector('.action-delete')).toBeTruthy();
    expect(el.querySelector('app-upload-signed-report')).toBeTruthy();
    expect(el.textContent).toContain('مشرف');
    expect(el.textContent).toContain('محكّم');
  });

  /* ─────────── المشرف (رئيس اللجنة) ─────────── */
  it('المشرف (رئيس اللجنة) يرى كل التقارير الأصلية والموقّعة', () => {
    setup('supervisor', null);
    reportsService.getAllReports.and.returnValue(res([G1, G2, G3, S1, S2]));
    fixture.detectChanges();

    expect(component.canSeeOriginals).toBeTrue();
    expect(component.canDeleteReports).toBeTrue();
    expect(component.reports.length).toBe(5);
    expect(component.total).toBe(5);

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.reports-table tbody tr').length).toBe(5);
    expect(el.textContent).toContain('مولّد آليًا');
    expect(el.querySelector('.action-delete')).toBeTruthy();
  });

  /* ─────────── المتقدم ─────────── */
  it('المتقدم يرى التقرير الموقّع من رئيس اللجنة فقط — بلا أصلية ولا أزرار رفع/حذف', () => {
    setup('applicant', APPLICANT);
    // S1_JUDGE: موقّع رفعه محكّم على طلب المتقدم — مخفي (النهائي من المشرف فقط)
    reportsService.getAllReports.and.returnValue(res([G1, S1, S1_JUDGE]));
    fixture.detectChanges();

    expect(component.canSeeOriginals).toBeFalse();
    expect(component.canDeleteReports).toBeFalse();
    expect(component.canUploadSigned).toBeFalse();
    expect(component.reports.length).toBe(1);
    expect(component.reportGroups.length).toBe(1);
    expect(component.reportGroups[0].originals.length).toBe(0);
    expect(component.reportGroups[0].signed.length).toBe(1);
    expect(component.reportGroups[0].code).toBe('REF-1');

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).not.toContain('مولّد آليًا');
    expect(el.textContent).toContain('موقّع مرفوع');
    expect(el.querySelector('.action-delete')).toBeNull();
    expect(el.querySelector('app-upload-signed-report')).toBeNull();
    expect(el.textContent).toContain('موقّع');
  });

  /* ─────────── المحكّم — التقارير المسندة ─────────── */
  it('المحكّم في المسندة يرى ما أنشأه/رفعه هو + تقارير المشرف على نفس الطلبات، ولا يرى تقارير باقي المحكّمين ولا تقاريره كمقدّم', () => {
    setup('judge', JUDGE);
    reportsService.getAllReports.and.returnValue(res([G1, G2, G3, S1, S2, G_OWN, S_OWN]));
    fixture.detectChanges();

    // G1 + S1: تقارير المشرف على طلب مسند → تظهر. G2 + S2: منشآت/مرفوعات المحكّم نفسه → تظهر.
    // G3: محكّم آخر → مخفي. G_OWN + S_OWN: طلب المحكّم كمقدّم → مخفي من المسندة (مكانه «تقاريري»).
    expect(component.canDeleteReports).toBeFalse();
    expect(component.canUploadSigned).toBeTrue();
    expect(reportsService.getAllReports).toHaveBeenCalledWith(jasmine.objectContaining({ scope: 'assigned' }));
    expect(reportsService.getReportsByUser).not.toHaveBeenCalled();
    const ids = component.reports.map((r) => r._id).sort();
    expect(ids).toEqual(['g1', 'g2', 's1', 's2']);
    // متقدمان: صاحب الطلب المسند app1 (G1+S1+S2)، وصاحب الطلب المسند app2 (G2)
    expect(component.reportGroups.length).toBe(2);

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('مولّد آليًا');
    expect(el.textContent).toContain('موقّع مرفوع');
    expect(el.querySelector('.action-delete')).toBeNull();
    expect(el.textContent).not.toContain('محكم آخر');
  });

  /* ─────────── المحكّم — «تقاريري» كمقدّم ─────────── */
  it('المحكّم في «تقاريري» يرى النهائي الموقّع من المشرف على طلباته كمقدّم فقط', () => {
    setup('judge', JUDGE, true);
    reportsService.getReportsByUser.and.returnValue(res([G_OWN, S_OWN, G2, S2]));
    fixture.detectChanges();

    // G_OWN: أصلي (حتى لو من المشرف) → مخفي. G2/S2: منشآت المحكّم على طلبات مُحكّمة → خارج «تقاريري».
    expect(component.myReports).toBeTrue();
    expect(component.canSeeOriginals).toBeFalse();
    expect(component.canUploadSigned).toBeFalse();
    expect(reportsService.getReportsByUser).toHaveBeenCalledWith(
      JUDGE.id,
      jasmine.objectContaining({ scope: 'mine' }),
    );
    const ids = component.reports.map((r) => r._id);
    expect(ids).toEqual(['s-own']);
    expect(component.reportGroups.length).toBe(1);
    expect(component.reportGroups[0].signed.length).toBe(1);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('تقاريري');
    expect(el.textContent).not.toContain('مولّد آليًا');
  });
});
