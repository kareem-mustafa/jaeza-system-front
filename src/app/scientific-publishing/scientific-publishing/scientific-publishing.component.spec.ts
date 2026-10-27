import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { PrizeScientificPublishingComponent } from './scientific-publishing.component';
import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AwardService } from '../../core/services/award.service';
import { AuthorService } from '../../core/services/author.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { NotificationService } from '../../core/services/notification.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';

describe('التحقق الصارم في فورم النشر العلمي (blur / Next / Submit / Draft)', () => {
  let component: PrizeScientificPublishingComponent;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        {
          provide: Router,
          useValue: { navigate: () => Promise.resolve(true), navigateByUrl: () => Promise.resolve(true) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {}, queryParamMap: { get: () => null } },
            paramMap: new Subject(),
            queryParamMap: new Subject(),
          },
        },
        {
          provide: AuthService,
          useValue: { getCurrentUser: () => ({ id: 'u1', role: 'applicant' }) },
        },
        {
          provide: ScientificPublishingService,
          useValue: {
            createApplication: () => of({ _id: 'app1' }),
            updateApplication: () => of({ _id: 'app1' }),
            getApplication: () => of(null),
          },
        },
        { provide: AwardService, useValue: { getAwards: () => of({ data: [] }) } },
        { provide: AuthorService, useValue: { getAuthors: () => of({ data: [] }) } },
        { provide: FileService, useValue: {} },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
        {
          provide: ConfirmationService,
          useValue: { confirmAction: () => Promise.resolve(true), confirm: () => Promise.resolve(true) },
        },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showError: () => undefined } },
      ],
    });
    TestBed.overrideComponent(PrizeScientificPublishingComponent, {
      set: { template: '' },
    });
    await loadFormRules();

    const fixture = TestBed.createComponent(PrizeScientificPublishingComponent);
    component = fixture.componentInstance;
    component['buildForm']();
    spyOn<any>(component, 'focusFirstError').and.stub();
  });

  it('الفورم يفتح نظيفًا: لا أخطاء ولا حقول حمراء', () => {
    expect(component.submitAttempted).toBeFalse();
    expect(component.summaryErrors.length).toBe(0);
    expect(component.form.get('personalData.fullName')?.touched).toBeFalse();
    expect(component.errorFor('personal-fullName')).toBe('');
  });

  it('الخطأ يظهر بعد الـblur فقط', () => {
    const control = component.form.get('entries.0.researchTitle');
    expect(component.errorFor('entry-0-researchTitle')).toBe('');

    control!.markAsTouched();
    expect(component.errorFor('entry-0-researchTitle')).toBeTruthy();
  });

  it('زر «التالي» يمنع الانتقال إذا كانت الخطوة الحالية ناقصة', () => {
    component.goToStep(2);

    expect(component.currentStep).toBe(1);
    expect(component.summaryErrors.length).toBeGreaterThan(0);
  });

  it('وضع المعاينة: التنقل بين الخطوات حر بدون أي تحقق', () => {
    component.previewMode = true;

    component.goToStep(3);

    expect(component.currentStep).toBe(3);
    expect(component.summaryErrors.length).toBe(0);
  });

  it('التقديم يتحقق من كل الخطوات وينقل إلى أول خطوة فيها خطأ', async () => {
    component.currentStep = 3;

    await component.submitApplication();

    expect(component.submitAttempted).toBeTrue();
    expect(component.summaryErrors.length).toBeGreaterThan(0);
    expect(component.currentStep).toBe(1);
  });

  it('المسودة تقبل الحقول الناقصة (الأشكال فقط)', () => {
    spyOn<any>(component, 'save').and.stub();

    component.saveDraft();

    expect(component['save']).toHaveBeenCalled();
  });

  it('المسودة تمنع الأشكال غير الصحيحة', () => {
    spyOn<any>(component, 'save').and.stub();
    component.form.get('entries.0.researchUrl')?.setValue('not-a-url');

    component.saveDraft();

    expect(component['save']).not.toHaveBeenCalled();
    expect(component.submitAttempted).toBeTrue();
  });

  it('وضع المعاينة يمنع الأخطاء الحمراء والتقديم النهائي', () => {
    component.form.get('entries.0.researchTitle')?.markAsTouched();
    component.previewMode = true;

    expect(component.errorFor('entry-0-researchTitle')).toBe('');
    expect(component.canSubmitFinal).toBeFalse();
  });
});
