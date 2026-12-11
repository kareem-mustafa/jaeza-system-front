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

  function setup(roleArea: 'admin' | 'supervisor' | 'applicant' | 'judge', user: any) {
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
        { provide: ActivatedRoute, useValue: { snapshot: { data: { roleArea } } } },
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
    expect(component.reports.length).toBe(5);
    expect(component.reportGroups.length).toBe(2);
    expect(reportsService.getAllReports).toHaveBeenCalled();

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.report-group').length).toBe(2);
    expect(el.querySelector('.group-section.originals')).toBeTruthy();
    expect(el.querySelector('.group-section.signed')).toBeTruthy();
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
    expect(component.reportGroups.length).toBe(2);

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.report-group').length).toBe(2);
    expect(el.querySelector('.group-section.originals')).toBeTruthy();
    expect(el.querySelector('.action-delete')).toBeTruthy();
  });

  /* ─────────── المتقدم ─────────── */
  it('المتقدم يرى التقرير الموقّع من رئيس اللجنة فقط — بلا أصلية ولا أزرار رفع/حذف', () => {
    setup('applicant', APPLICANT);
    reportsService.getAllReports.and.returnValue(res([G1, S1]));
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
    expect(el.querySelector('.group-section.originals')).toBeNull();
    expect(el.querySelector('.group-section.signed')).toBeTruthy();
    expect(el.querySelector('.action-delete')).toBeNull();
    expect(el.querySelector('app-upload-signed-report')).toBeNull();
    expect(el.textContent).toContain('موقّع');
  });

  /* ─────────── المحكّم ─────────── */
  it('المحكّم يرى فقط تقاريره المرفوعة في الطلبات المسندة + الموقّع لطلباته، ولا يرى تقارير باقي المحكّمين', () => {
    setup('judge', JUDGE);
    reportsService.getAllReports.and.returnValue(res([G2, G3, S1, S2]));
    reportsService.getReportsByUser.and.returnValue(res([G_OWN, S_OWN]));
    fixture.detectChanges();

    // g3: محكّم آخر → مخفي. S1: موقّع المشرف على طلب مسند (ليس رفعه) → مخفي.
    // G_OWN: أصلي على طلبه هو → مخفي. يظهر: G2 (رفعه) + S2 (رفعه) + S_OWN (موقّع طلبه).
    expect(component.canDeleteReports).toBeFalse();
    expect(component.canUploadSigned).toBeTrue();
    const ids = component.reports.map((r) => r._id).sort();
    expect(ids).toEqual(['g2', 's-own', 's2']);
    // ثلاثة متقدمين مختلفين: صاحب الطلب المسند app1، صاحب الطلب المسند app2، والمحكّم نفسه كمتقدم
    expect(component.reportGroups.length).toBe(3);

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.group-section.originals')).toBeTruthy();
    expect(el.querySelector('.group-section.signed')).toBeTruthy();
    expect(el.querySelector('.action-delete')).toBeNull();
    expect(el.textContent).not.toContain('محكم آخر');
  });
});
