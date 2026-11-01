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
import { FormRulesService } from '../../core/services/form-rules.service';

describe('التحقق الصارم في فورم النشر العلمي (blur / Next / Submit / Draft)', () => {
  let component: PrizeScientificPublishingComponent;
  let rules: FormRulesService;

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
    rules = TestBed.inject(FormRulesService);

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

  it('الخطأ يظهر بعد محاولة التقديم فقط', () => {
    const control = component.form.get('entries.0.researchTitle');
    expect(component.errorFor('entry-0-researchTitle')).toBe('');

    control!.markAsTouched();
    component.submitAttempted = true;
    expect(component.errorFor('entry-0-researchTitle')).toBeTruthy();
  });

  it('زر «التالي» يتنقل بحرية بين الخطوات (التحقق عند التقديم فقط)', () => {
    component.goToStep(2);

    expect(component.currentStep).toBe(2);
    expect(component.summaryErrors.length).toBe(0);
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

  it('قبل الإصلاح: الحقول الأربعة في قواعد النشر العلمي تنتج أخطاء control مفقود', () => {
    const four = [
      'isSpecialized',
      'councilRatingBand',
      'quartile',
      'researcherRole',
    ];
    const original = rules.rules;
    const legacy = JSON.parse(JSON.stringify(original));
    const humanFields = original.forms['superiorityHuman'].fields;

    for (const field of four) {
      const path = `internationalResearchEvaluation.*.${field}`;
      legacy.forms.scientificPublishing.fields[path] = JSON.parse(
        JSON.stringify(humanFields[path]),
      );
    }

    (rules as any).data = legacy;
    try {
      const paths = rules
        .validateForm('scientificPublishing', component.form, {
          internationalResearchEvaluation: 'entries',
        })
        .map((error) => error.path);

      for (const field of four) {
        expect(paths)
          .withContext(`القاعدة القديمة يجب أن تطلب ${field}`)
          .toContain(`internationalResearchEvaluation.0.${field}`);
      }
    } finally {
      (rules as any).data = original;
    }
  });

  it('بعد الإصلاح: قواعد النشر العلمي الحالية لا تنتج أخطاء control مفقود', () => {
    const paths = rules
      .validateForm('scientificPublishing', component.form, {
        internationalResearchEvaluation: 'entries',
      })
      .map((error) => error.path);

    for (const field of [
      'isSpecialized',
      'councilRatingBand',
      'quartile',
      'researcherRole',
    ]) {
      expect(paths)
        .withContext(`يجب ألا يطلب النشر العلمي الحقل ${field}`)
        .not.toContain(`internationalResearchEvaluation.0.${field}`);
    }
  });

  it('createEntryGroup يستبعد صف مقدّم الطلب من المؤلفين', () => {
    const APPLICANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    (component as any).applicantAuthorId = APPLICANT;

    const group = (component as any).createEntryGroup({
      researchAuthors: [
        { _id: APPLICANT, isApplicant: true },
        { _id: OTHER },
        APPLICANT,
      ],
    } as any);

    expect((group.get('researchAuthors') as any).value).toEqual([OTHER]);
  });

  it('buildApplicationFromForm لا يُرسل معرّف مقدّم الطلب ضمن researchAuthors', () => {
    const APPLICANT = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    (component as any).applicantAuthorId = APPLICANT;

    const authors = component.form.get('entries.0.researchAuthors') as any;
    authors.at(0).setValue(APPLICANT);
    authors.push((component as any).fb.control(OTHER));

    const application = (component as any).buildApplicationFromForm();
    expect(application.internationalResearchEvaluation[0].researchAuthors).toEqual([OTHER]);
  });
});
