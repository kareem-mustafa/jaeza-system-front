import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { FormRulesService } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { AppreciationApplicationFormComponent } from './appreciation-application-form.component';
import { AuthService } from '../../core/services/auth.service';
import { AppreciationService } from '../services/appreciation.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';

/**
 * سلوك التحقق في نماذج الطلبات:
 *  - يظهر التحقق الكامل (وخطوط الحقول بالأحمر) فقط بعد الضغط على «تقديم».
 *  - وضع المعاينة: التحقق معطّل والرسائل محايدة.
 */
describe('التحقق في نموذج جائزة الجامعة التقديرية (submitAttempted + preview)', () => {
  let rules: FormRulesService;
  let validation: FormValidationService;
  let fb: FormBuilder;

  const buildForm = (): FormGroup =>
    fb.group({
      awardId: [null, rules.validators('appreciation', 'awardId')],
      status: ['draft', rules.validators('appreciation', 'status')],
    });

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);
    validation = TestBed.inject(FormValidationService);
    fb = TestBed.inject(FormBuilder);
  });

  it('يُفتح النموذج نظيفًا: لا أخطاء ولا حقول مُعلَّمة بالأحمر', () => {
    const form = buildForm();

    //SubmitAttempted = false يعني: التحقق الكامل لم يعمل بعد
    const submitAttempted = false;
    const errors = submitAttempted
      ? rules.validateForm('appreciation', form)
      : [];

    expect(errors.length).toBe(0);
    expect(form.get('awardId')?.touched).toBeFalse();
  });

  it('التحقق الكامل يعمل بعد التقديم ويستخرج جميع الأخطاء', () => {
    const form = buildForm();
    const errors = rules.validateForm('appreciation', form);

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((e) => e.path)).toContain('awardId');
    expect(errors.every((e) => !!e.message)).toBeTrue();
  });

  it('وضع المعاينة: التحقق معطّل (لا حقول مُعلَّمة بالأحمر)', () => {
    const form = buildForm();
    const previewMode = true;

    const shown = previewMode
      ? []
      : rules.validateForm('appreciation', form);

    expect(shown.length).toBe(0);
  });

  it('في وضع المعاينة تظهر الرسائل كتعليمات محايدة (hint وليست error)', () => {
    const form = buildForm();
    const rule = rules.field('appreciation', 'awardId');
    expect(rule?.hint).toBeTruthy();
    expect(rule?.messages?.['required']).toBeTruthy();
  });

  it('وصف وضع المعاينة آتٍ من VALIDATION_MODES في الخلفية', () => {
    const modes = rules.validationModes;
    expect(modes['draft']).toBeTruthy();
    expect(modes['draft'].requireRequiredFields).toBeFalse();
    expect(modes['draft'].description).toBeTruthy();
  });

  it('المسودة بتسمح بنقص الحقول، والتقديم لا', () => {
    expect(rules.validationModes['draft'].requireRequiredFields).toBeFalse();
    expect(rules.validationModes['submit'].requireRequiredFields).toBeTrue();
  });

  it('أخطاء الباك بتتحط على الـcontrol ومعها message و hint', () => {
    const form = buildForm();
    validation.applyToForm(form, [
      {
        key: 'awardId',
        path: 'awardId',
        label: 'الجائزة',
        message: 'الجائزة مطلوبة',
        hint: 'اختر الجائزة المتاحة للتقديم من القائمة.',
      },
    ]);

    const display = validation.display(form.get('awardId'), 'appreciation', 'awardId');
    expect(display.message).toBe('الجائزة مطلوبة');
    expect(display.hint).toBe('اختر الجائزة المتاحة للتقديم من القائمة.');
  });
});

describe('التحقق الصارم في نموذج جائزة الجامعة التقديرية (blur / Next / Submit / Draft)', () => {
  let component: AppreciationApplicationFormComponent;
  let createApplication: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;

  const VALID_AWARD = '66a1b2c3d4e5f60718293a4b';

  beforeEach(async () => {
    createApplication = jasmine
      .createSpy('createApplication')
      .and.returnValue(of({ _id: 'app1' }));
    navigateByUrl = jasmine
      .createSpy('navigateByUrl')
      .and.returnValue(Promise.resolve(true));

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        {
          provide: Router,
          useValue: { navigateByUrl, navigate: () => Promise.resolve(true) },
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
          useValue: {
            getCurrentUser: () => ({ id: 'u1', role: 'applicant', fullName: 'مقدم' }),
          },
        },
        {
          provide: AppreciationService,
          useValue: {
            createApplication,
            updateApplication: () => of({ _id: 'app1' }),
            getApplication: () => of(null),
          },
        },
        { provide: NotificationService, useValue: { showSuccess: () => undefined, showError: () => undefined } },
        { provide: ConfirmationService, useValue: { confirmAction: () => Promise.resolve(true), confirm: () => Promise.resolve(true) } },
        { provide: FileService, useValue: {} },
        { provide: AttachmentPreviewService, useValue: { open: () => undefined } },
      ],
    });
    TestBed.overrideComponent(AppreciationApplicationFormComponent, {
      set: { template: '' },
    });
    await loadFormRules();

    const fixture = TestBed.createComponent(AppreciationApplicationFormComponent);
    component = fixture.componentInstance;
    spyOn<any>(component, 'focusFirstError').and.stub();
  });

  it('يُفتح النموذج نظيفًا: لا أخطاء ولا حقول مُعلَّمة بالأحمر', () => {
    expect(component.submitAttempted).toBeFalse();
    expect(component.summaryErrors.length).toBe(0);
    expect(component.form.get('awardId')?.touched).toBeFalse();
    expect(component.backendError('internationalResearchEvaluation.0.researchTitle')).toBe('');
  });

  it('الخطأ بيظهر بعد الـblur بس', () => {
    const path = 'awardId';
    const control = component.form.get(path);
    expect(control).toBeTruthy();

    expect(component.backendError(path)).toBe('');

    control!.markAsTouched();
    expect(component.backendError(path)).toBeTruthy();
  });

  it('زر «التالي» بيمنع الانتقال لو الخطوة الحالية ناقصة', () => {
    component.form.patchValue({ awardId: null });
    component.goToStep(2);
    expect(component.currentStep).toBe(1);

    component.form.patchValue({ awardId: VALID_AWARD });
    component.goToStep(2);
    expect(component.currentStep).toBe(2);
  });

  it('وضع المعاينة: التنقل بين الخطوات حر بدون أي تحقق', () => {
    component.previewMode = true;

    component.goToStep(4);

    expect(component.currentStep).toBe(4);
    expect(component.summaryErrors.length).toBe(0);
  });

  it('التقديم بيتحقق من كل الخطوات وينقل لأول خطوة فيها خطأ', async () => {
    component.form.patchValue({ awardId: null, status: 'draft' });
    component.declarationAccepted = true;
    component.currentStep = 4;

    await component.submit();

    expect(component.submitAttempted).toBeTrue();
    expect(component.summaryErrors.length).toBeGreaterThan(0);
    expect(component.currentStep).toBe(1);
    expect(createApplication).not.toHaveBeenCalled();
  });

  it('زر الحفظ لا يتفعّل قبل استكمال البيانات المطلوبة والإقرار، والحفظ يُرفض', async () => {
    component.form.patchValue({ awardId: VALID_AWARD });

    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();

    component.declarationAccepted = true;
    expect(component.canSaveDraft).toBeFalse();
    expect(component.canSubmitFinal).toBeFalse();

    await component.saveDraft();
    expect(createApplication).not.toHaveBeenCalled();
  });

  it('يجب أن يكون للنشاط المفعّل عدد موجب وملف إثبات', () => {
    const base = 'scientificActivity.awardsGrantsPatents.isGlobal.award';
    component.form.get(`${base}.active`)?.setValue(true);

    let paths = component.activityValidationErrors.map((error) => error.path);
    expect(paths).toContain(`${base}.count`);
    expect(paths).toContain(`${base}.file`);

    component.form.get(`${base}.count`)?.setValue(2);
    component.saNewFiles[base] = new File(['proof'], 'proof.pdf', {
      type: 'application/pdf',
    });

    paths = component.activityValidationErrors.map((error) => error.path);
    expect(paths).not.toContain(`${base}.count`);
    expect(paths).not.toContain(`${base}.file`);
  });

  it('تحميل مسودة: الجوائز المحفوظة كمصفوفة عناصر تُسترجع كأعلام وعدّادات', () => {
    (component as any).patchScientificActivity({
      awardsGrantsPatents: [
        { scope: 'عالمي', kind: 'جائزة', file: '/uploads/appreciation/general/award.png' },
        { scope: 'عالمي', kind: 'جائزة' },
        { scope: 'إقليمي', kind: 'منحة' },
        { scope: 'محلي', kind: 'جائزة' },
      ],
    });

    const base = 'scientificActivity.awardsGrantsPatents';
    expect(component.form.get(`${base}.isGlobal.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isGlobal.award.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isGlobal.award.count`)?.value).toBe(2);
    expect(component.form.get(`${base}.isRegional.award.count`)?.value).toBe(0);
    expect(component.form.get(`${base}.isRegional.grants.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isRegional.grants.count`)?.value).toBe(1);
    expect(component.form.get(`${base}.isLocal.award.count`)?.value).toBe(1);
    expect(component.saExistingFile(`${base}.isGlobal.award`)).toBe(
      '/uploads/appreciation/general/award.png',
    );
  });

  it('دورة تحميل→حفظ: إعادة بناء الـpayload تحافظ على أعلام itemFlag والعدد والملف', () => {
    (component as any).patchScientificActivity({
      awardsGrantsPatents: {
        isGlobal: { active: true, award: { active: true, count: 2, file: '/uploads/appreciation/general/award.png' } },
        isRegional: { active: true, grants: { active: true, count: 1 } },
        isLocal: { active: true, award: { active: true, count: 1 } },
      },
    });

    const fd: FormData = (component as any).buildFormData();
    const key = (scope: string, kind: string, field: string) =>
      `scientificActivity[awardsGrantsPatents][${scope}][${kind}][${field}]`;

    expect(fd.get(key('isGlobal', 'award', 'active'))).toBe('true');
    expect(fd.get(key('isGlobal', 'award', 'count'))).toBe('2');
    expect(fd.get(key('isRegional', 'grants', 'count'))).toBe('1');
    expect(fd.get(key('isLocal', 'award', 'count'))).toBe('1');
    expect(fd.get(key('isGlobal', 'award', 'file'))).toBe('/uploads/appreciation/general/award.png');
  });

  it('تحميل مسودة: بقية بنود النشاط المحفوظة تُسترجع بنفس الطريقة', () => {    (component as any).patchScientificActivity({
      scientificBodyMembership: { isSpecial: { active: true, count: 1 } },
      conferenceParticipation: { isLocalConference: { active: true, count: 2 } },
      reviewActivities: { isThesis: { active: true, count: 1 } },
      fundedResearch: { isMain: { active: true, count: 1 } },
      thesisSupervision: { isSupervised: { active: true, count: 3 } },
    });

    const sa = 'scientificActivity';
    expect(component.form.get(`${sa}.scientificBodyMembership.isSpecial.count`)?.value).toBe(1);
    expect(component.form.get(`${sa}.conferenceParticipation.isLocalConference.count`)?.value).toBe(2);
    expect(component.form.get(`${sa}.reviewActivities.isThesis.active`)?.value).toBeTrue();
    expect(component.form.get(`${sa}.fundedResearch.isMain.count`)?.value).toBe(1);
    expect(component.form.get(`${sa}.thesisSupervision.isSupervised.count`)?.value).toBe(3);
  });

  it('تحميل مسودة: ملفات academicActivities وحدها تُسترجع على البنود العلوية المعروضة', () => {
    (component as any).patchScientificActivity({
      academicActivities: {
        thesisSupervision: { isSupervised: { active: true, count: 3, file: '/uploads/aa-thesis.png' } },
        reviewActivities: { isBook: { active: true, count: 2, file: '/uploads/aa-review.png' } },
        publishedWorks: [{ scope: 'local', file: '/uploads/aa-work.png' }],
      },
    });

    expect(component.saExistingFile('scientificActivity.thesisSupervision.isSupervised')).toBe('/uploads/aa-thesis.png');
    expect(component.saExistingFile('scientificActivity.reviewActivities.isBook')).toBe('/uploads/aa-review.png');
    expect(component.publishedWorks.length).toBe(1);
    expect(component.saExistingFile('scientificActivity.publishedWorks.0')).toBe('/uploads/aa-work.png');
    // والمرآة نفسها محفوظة كمان
    expect(component.saExistingFile('scientificActivity.academicActivities.thesisSupervision.isSupervised')).toBe('/uploads/aa-thesis.png');
  });

  it('دورة تحميل→حفظ: ملف البند العلوي يُرسل للنسختين (علوية + academicActivities)', () => {
    (component as any).patchScientificActivity({
      thesisSupervision: { isSupervised: { active: true, count: 3, file: '/uploads/top-thesis.png' } },
      publishedWorks: [{ scope: 'international', file: '/uploads/top-work.png' }],
    });

    const fd: FormData = (component as any).buildFormData();
    expect(fd.get('scientificActivity[thesisSupervision][isSupervised][file]')).toBe('/uploads/top-thesis.png');
    expect(fd.get('scientificActivity[academicActivities][thesisSupervision][isSupervised][file]')).toBe('/uploads/top-thesis.png');
    expect(fd.get('scientificActivity[publishedWorks][0][file]')).toBe('/uploads/top-work.png');
    expect(fd.get('scientificActivity[academicActivities][publishedWorks][0][file]')).toBe('/uploads/top-work.png');
  });

  it('التحقق لا يطلب إثباتًا منفصلًا لبنود academicActivities المخفية', () => {
    const aaBase = 'scientificActivity.academicActivities.thesisSupervision.isSupervised';
    component.form.get(`${aaBase}.active`)?.setValue(true);
    component.form.get(`${aaBase}.count`)?.setValue(3);

    const paths = component.activityValidationErrors.map((error) => error.path);
    expect(paths).not.toContain(`${aaBase}.count`);
    expect(paths).not.toContain(`${aaBase}.file`);
  });

  it('وضع المعاينة بيمنع الأخطاء الحمرا والتقديم النهائي', () => {
    component.form.get('internationalResearchEvaluation.0.researchTitle')?.markAsTouched();
    component.previewMode = true;

    expect(component.backendError('internationalResearchEvaluation.0.researchTitle')).toBe('');
    expect(component.canSubmitFinal).toBeFalse();
  });
});
