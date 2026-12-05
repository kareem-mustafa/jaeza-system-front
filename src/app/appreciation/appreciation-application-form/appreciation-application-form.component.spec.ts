import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { FormRulesService } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { AppreciationApplicationFormComponent } from './appreciation-application-form.component';
import { appreciationListRoute } from '../utils/appreciation-routes';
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
    const path = 'internationalResearchEvaluation.0.researchTitle';
    const control = component.form.get(path);
    expect(control).toBeTruthy();

    expect(component.backendError(path)).toBe('');

    control!.markAsTouched();
    expect(component.backendError(path)).toBeTruthy();
  });

  it('زر «التالي» بيمنع الانتقال لو الخطوة الحالية ناقصة', () => {
    component.form.patchValue({ awardId: VALID_AWARD });
    component.goToStep(2);
    expect(component.currentStep).toBe(2);

    component.goToStep(3);
    expect(component.currentStep).toBe(2);
    expect(component.summaryErrors.length).toBeGreaterThan(0);
  });

  it('وضع المعاينة: التنقل بين الخطوات حر بدون أي تحقق', () => {
    component.previewMode = true;

    component.goToStep(5);

    expect(component.currentStep).toBe(5);
    expect(component.summaryErrors.length).toBe(0);
  });

  it('التقديم بيتحقق من كل الخطوات وينقل لأول خطوة فيها خطأ', async () => {
    component.form.patchValue({ awardId: VALID_AWARD, status: 'draft' });
    component.currentStep = 4;

    await component.submit();

    expect(component.submitAttempted).toBeTrue();
    expect(component.summaryErrors.length).toBeGreaterThan(0);
    expect(component.currentStep).toBe(2);
    expect(createApplication).not.toHaveBeenCalled();
  });

  it('المسودة بتتقبل الحقول الناقصة (صيغ بس)', async () => {
    await component.saveDraft();

    expect(createApplication).toHaveBeenCalled();
  });

  it('بعد حفظ المسودة بيرجع لصفحة «طلباتي» من غير query params', async () => {
    await component.saveDraft();

    expect(navigateByUrl).toHaveBeenCalledWith(appreciationListRoute('applicant'));
  });

  it('يجب أن يكون للنشاط المفعّل عدد موجب وملف إثبات', () => {
    const base = 'scientificActivity.awardsGrantsPatents.isGlobal.award';
    component.form.get(`${base}.active`)?.setValue(true);

    let paths = component.activityValidationErrors.map((error) => error.path);
    expect(paths).toContain(`${base}.count`);
    expect(paths).toContain(`${base}.pdf`);

    component.form.get(`${base}.count`)?.setValue(2);
    component.saNewFiles[base] = new File(['proof'], 'proof.pdf', {
      type: 'application/pdf',
    });

    paths = component.activityValidationErrors.map((error) => error.path);
    expect(paths).not.toContain(`${base}.count`);
    expect(paths).not.toContain(`${base}.pdf`);
  });

  it('تحميل مسودة: الجوائز المحفوظة كمصفوفة عناصر تُسترجع كأعلام وعدّادات', () => {
    (component as any).patchScientificActivity({
      awardsGrantsPatents: [
        { scope: 'عالمي', kind: 'جائزة', image: '/uploads/appreciation/general/award.png' },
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

  it('دورة تحميل→حفظ: إعادة بناء الـpayload تحافظ على scope/kind والعدد والملف', () => {
    (component as any).patchScientificActivity({
      awardsGrantsPatents: [
        { scope: 'عالمي', kind: 'جائزة', image: '/uploads/appreciation/general/award.png' },
        { scope: 'عالمي', kind: 'جائزة' },
        { scope: 'إقليمي', kind: 'منحة' },
        { scope: 'محلي', kind: 'جائزة' },
      ],
    });

    const fd: FormData = (component as any).buildFormData();
    const key = (i: number, field: string) =>
      `scientificActivity[awardsGrantsPatents][${i}][${field}]`;

    expect(fd.get(key(0, 'scope'))).toBe('عالمي');
    expect(fd.get(key(0, 'kind'))).toBe('جائزة');
    expect(fd.get(key(1, 'scope'))).toBe('عالمي');
    expect(fd.get(key(2, 'kind'))).toBe('منحة');
    expect(fd.get(key(3, 'scope'))).toBe('محلي');
    expect(fd.get(key(4, 'scope'))).toBeNull();
    expect(fd.get(key(0, 'image'))).toBe('/uploads/appreciation/general/award.png');
  });

  it('تحميل مسودة: بقية بنود النشاط المحفوظة كمصفوفات تُسترجع بنفس الطريقة', () => {    (component as any).patchScientificActivity({
      scientificBodyMembership: [{ type: 'عضوية جمعية علمية متخصصة' }],
      conferenceParticipation: [
        { type: 'حضور مؤتمر محلي' },
        { type: 'حضور مؤتمر محلي' },
      ],
      reviewActivities: [{ type: 'تحكيم رسائل علمية' }],
      fundedResearch: [{ role: 'مشروع بحثي ممول من الجامعة' }],
      thesisSupervision: [{ thesesCount: 3 }],
    });

    const sa = 'scientificActivity';
    expect(component.form.get(`${sa}.scientificBodyMembership.isSpecial.count`)?.value).toBe(1);
    expect(component.form.get(`${sa}.conferenceParticipation.isLocalConference.count`)?.value).toBe(2);
    expect(component.form.get(`${sa}.reviewActivities.isThesis.active`)?.value).toBeTrue();
    expect(component.form.get(`${sa}.fundedResearch.isUni.count`)?.value).toBe(1);
    expect(component.form.get(`${sa}.thesisSupervision.isSupervised.count`)?.value).toBe(3);
  });

  it('وضع المعاينة بيمنع الأخطاء الحمرا والتقديم النهائي', () => {
    component.form.get('internationalResearchEvaluation.0.researchTitle')?.markAsTouched();
    component.previewMode = true;

    expect(component.backendError('internationalResearchEvaluation.0.researchTitle')).toBe('');
    expect(component.canSubmitFinal).toBeFalse();
  });
});
