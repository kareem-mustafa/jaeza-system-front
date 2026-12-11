import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { AppreciationApplicationDetailsComponent } from './appreciation-application-details.component';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { NotificationService } from '../../core/services/notification.service';
import { AppreciationService } from '../services/appreciation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { ReportsService } from '../../core/services/reports.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';

/**
 * زر التعديل عند رئيس اللجنة (supervisor):
 *  - يجب أن يكون ظاهرًا وغير معطّل.
 *  - وينبغي أن ينقل إلى صفحة التعديل وليس إلى صفحة التفاصيل مجددًا.
 */
describe('AppreciationApplicationDetailsComponent — تعديل الطلب', () => {
  let component: AppreciationApplicationDetailsComponent;
  let router: jasmine.SpyObj<Router>;
  let authStub: { getCurrentUser: jasmine.Spy };

  const buildApplication = (status: string) => ({
    _id: 'app1',
    referenceCode: 'SAP-0001',
    status,
    awardId: { _id: 'aw1', title: 'جائزة' },
    applicantId: { _id: 'owner-1', fullName: 'المتقدم' },
    judgmentIds: [{ _id: 'j1', fullName: 'محكّم' }],
    judgeProgress: [{ judgeId: 'j1', status: 'started' }],
    internationalResearchEvaluation: [],
    scientificActivity: {},
    internationalPublishing: {},
    createdAt: new Date().toISOString(),
  });

  beforeEach(async () => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl', 'navigate']);
    authStub = {
      getCurrentUser: jasmine.createSpy().and.returnValue({
        id: 'supervisor-1',
        role: 'supervisor',
        fullName: 'رئيس اللجنة',
      }),
    };

    TestBed.configureTestingModule({
      declarations: [AppreciationApplicationDetailsComponent],
      imports: [HttpClientTestingModule],
      providers: [
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: authStub },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { roleArea: 'supervisor' } },
            paramMap: new Subject(),
            queryParamMap: new Subject(),
          },
        },
        {
          provide: AppreciationService,
          useValue: {
            getApplication: () => ({ subscribe: () => undefined }),
            getEvaluations: () => ({ subscribe: () => undefined }),
            getEvaluationSummary: () => ({ subscribe: () => undefined }),
            getMyEvaluation: () => ({ subscribe: () => undefined }),
            getJudgeEvaluationPdf: () => ({ subscribe: () => undefined }),
            getSupervisorEvaluationPdf: () => ({ subscribe: () => undefined }),
          },
        },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showWarning: () => undefined, showError: () => undefined } },
        { provide: ConfirmationService, useValue: { confirm: () => Promise.resolve(true), confirmAction: () => Promise.resolve(true) } },
        { provide: FileService, useValue: { fetchReportViewBlob: () => ({ subscribe: () => undefined }) } },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
        { provide: ReportsService, useValue: { getReportsByApplication: () => ({ subscribe: () => undefined }), deleteReportById: () => ({ subscribe: () => undefined }) } },
      ],
    });
    await loadFormRules();

    const fixture = TestBed.createComponent(AppreciationApplicationDetailsComponent);
    component = fixture.componentInstance;
  });

  it('رئيس اللجنة: التعديل مسموح', () => {
    component['application'] = buildApplication('under_review') as any;
    expect(component.canEdit).toBeTrue();
  });

  it('رئيس اللجنة: زر التعديل ينقل إلى صفحة التعديل (وليس التفاصيل)', () => {
    component['application'] = buildApplication('under_review') as any;

    component.editApplication();

    expect(router.navigateByUrl).toHaveBeenCalled();
    const url = router.navigateByUrl.calls.mostRecent().args[0] as string;
    expect(url).toBe('/supervisor/appreciation-applications/app1/edit');
    expect(url).not.toBe('/supervisor/appreciation-applications/app1');
  });

  it('المتقدم: التعديل مسموح في المسودة فقط', () => {
    authStub.getCurrentUser.and.returnValue({
      id: 'owner-1',
      role: 'applicant',
      fullName: 'المتقدم',
    });
    component['application'] = buildApplication('draft') as any;
    expect(component.canEdit).toBeTrue();

    component['application'] = buildApplication('under_review') as any;
    expect(component.canEdit).toBeFalse();
  });

  it('رئيس اللجنة: الطلب في المسودة يعدّله صاحب الطلب فقط (مطابق للخلفية)', () => {
    component['application'] = buildApplication('draft') as any;
    expect(component.canEdit).toBeFalse();
    expect(component.editLockReason).toContain('المسودة');
  });

  it('يعرض النشاط العلمي المحفوظ بأعلام itemFlag (قطاع العلوم) داخل مجموعاته', () => {
    const application = buildApplication('under_review');
    application.scientificActivity = {
      awardsGrantsPatents: {
        isGlobal: { active: true, award: { active: true, count: 2 } },
        isLocal: { active: true, grants: { active: true, count: 1 } },
      },
      scientificBodyMembership: { isSpecial: { active: true, count: 1 } },
      conferenceParticipation: { isLocalConference: { active: true, count: 2 } },
      thesisSupervision: { isSupervised: { active: true, count: 3 } },
      reviewActivities: { isThesis: { active: true, count: 1 } },
      fundedResearch: { isMain: { active: true, count: 1 } },
    } as any;
    component['application'] = application as any;

    const groups = (component as any).buildActivityGroups() as Array<{
      fields: Array<{ key: string; active: boolean; count: number | null }>;
    }>;
    const fields = groups.flatMap((group) => group.fields);
    const field = (key: string) => fields.find((item) => item.key === key);

    expect(field('agp.isGlobal.award')?.count).toBe(2);
    expect(field('agp.isLocal.grants')?.active).toBeTrue();
    expect(field('scientificBodyMembership.isSpecial')?.count).toBe(1);
    expect(field('conferenceParticipation.isLocalConference')?.count).toBe(2);
    expect(field('thesisSupervision.isSupervised')?.count).toBe(3);
    expect(field('reviewActivities.isThesis')?.active).toBeTrue();
    expect(field('fundedResearch.isMain')?.count).toBe(1);
  });
});
