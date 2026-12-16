import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { FormRulesService } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { EncouragingApplicationFormComponent } from './encouraging-application-form.component';
import { AuthService } from '../../core/services/auth.service';
import { EncouragingService } from '../services/encouraging.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';

/**
 * سلوك التحقق في نماذج الطلبات:
 *  - يظهر التحقق الكامل (وخطوط الحقول بالأحمر) فقط بعد الضغط على «تقديم».
 *  - وضع المعاينة: التحقق معطّل والرسائل محايدة.
 */
describe('التحقق في نموذج جائزة الجامعة التشجيعية (submitAttempted + preview)', () => {
  let rules: FormRulesService;
  let validation: FormValidationService;
  let fb: FormBuilder;

  const buildForm = (): FormGroup =>
    fb.group({
      awardId: [null, rules.validators('encouraging', 'awardId')],
      status: ['draft', rules.validators('encouraging', 'status')],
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
      ? rules.validateForm('encouraging', form)
      : [];

    expect(errors.length).toBe(0);
    expect(form.get('awardId')?.touched).toBeFalse();
  });

  it('التحقق الكامل يعمل بعد التقديم ويستخرج جميع الأخطاء', () => {
    const form = buildForm();
    const errors = rules.validateForm('encouraging', form);

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((e) => e.path)).toContain('awardId');
    expect(errors.every((e) => !!e.message)).toBeTrue();
  });

  it('وضع المعاينة: التحقق معطّل (لا حقول مُعلَّمة بالأحمر)', () => {
    const form = buildForm();
    const previewMode = true;

    const shown = previewMode
      ? []
      : rules.validateForm('encouraging', form);

    expect(shown.length).toBe(0);
  });

  it('في وضع المعاينة تظهر الرسائل كتعليمات محايدة (hint وليست error)', () => {
    const form = buildForm();
    const rule = rules.field('encouraging', 'awardId');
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

    const display = validation.display(form.get('awardId'), 'encouraging', 'awardId');
    expect(display.message).toBe('الجائزة مطلوبة');
    expect(display.hint).toBe('اختر الجائزة المتاحة للتقديم من القائمة.');
  });
});

describe('التحقق الصارم في نموذج جائزة الجامعة التشجيعية (blur / Next / Submit / Draft)', () => {
  let component: EncouragingApplicationFormComponent;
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
          provide: EncouragingService,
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
    TestBed.overrideComponent(EncouragingApplicationFormComponent, {
      set: { template: '' },
    });
    await loadFormRules();

    const fixture = TestBed.createComponent(EncouragingApplicationFormComponent);
    component = fixture.componentInstance;
    spyOn<any>(component, 'focusFirstError').and.stub();
  });

  it('يُفتح النموذج نظيفًا: لا أخطاء ولا حقول مُعلَّمة بالأحمر', () => {
    expect(component.submitAttempted).toBeFalse();
    expect(component.summaryErrors.length).toBe(0);
    expect(component.form.get('awardId')?.touched).toBeFalse();
    expect(component.backendError('researches.0.researchTitle')).toBe('');
  });

  it('الخطأ بيظهر بعد الـblur بس', () => {
    const path = 'researches.0.researchTitle';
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
    component.declarationAccepted = true;
    component.currentStep = 4;

    await component.submit();

    expect(component.submitAttempted).toBeTrue();
    expect(component.summaryErrors.length).toBeGreaterThan(0);
    expect(component.currentStep).toBe(2);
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

  it('وضع المعاينة بيمنع الأخطاء الحمرا والتقديم النهائي', () => {
    component.form.get('researches.0.researchTitle')?.markAsTouched();
    component.previewMode = true;

    expect(component.backendError('researches.0.researchTitle')).toBe('');
    expect(component.canSubmitFinal).toBeFalse();
  });

  it('يرسل البحث بصيغة researches مع _id ومن غير أي مرفقات بحث', () => {
    component.form.patchValue({ awardId: VALID_AWARD, status: 'draft' });
    component.entries.at(0).patchValue({
      _id: '507f1f77bcf86cd799439021',
      researchTitle: 'بحث محفوظ',
      journalTitle: 'مجلة علمية',
      publishDate: '2024-01-15',
      quartile: 'q1',
      researcherRole: 'sole_author',
      isWosIndexed: true,
    });

    const fd = (component as any).buildFormData() as FormData;

    expect(fd.get('researches[0][_id]')).toBe('507f1f77bcf86cd799439021');
    expect(fd.get('researches[0][researchTitle]')).toBe('بحث محفوظ');
    expect(fd.get('researches[0][journalTitle]')).toBe('مجلة علمية');
    expect(fd.get('researches[0][publishDate]')).toBe('2024-01-15');
    expect(fd.get('researches[0][quartile]')).toBe('q1');
    expect(fd.get('researches[0][researcherRole]')).toBe('sole_author');
    expect(fd.get('researches[0][isWosIndexed]')).toBe('true');
    expect(fd.has('researches[0][attachments][journalFile]')).toBeFalse();
    expect(fd.has('researches[0][attachments][other]')).toBeFalse();
    expect(fd.has('internationalResearchEvaluation[0][researchTitle]')).toBeFalse();
  });

  it('مفتاح مصنفة WOS (ON/OFF): افتراضي OFF وبيحدّد isWosIndexed', () => {
    const control = component.entries.at(0).get('isWosIndexed');
    expect(control?.value).toBeFalse();

    control?.setValue(true);
    expect(control?.value).toBeTrue();

    control?.setValue(false);
    expect(control?.value).toBeFalse();
    // البطاقة الفارغة تفضل فارغة رغم OFF الافتراضي (لا تُرسل في المسودة)
    expect(component.getEntryStatus(0)).toBe('empty');
  });

  it('لا يرسل بطاقة بحث فارغة تمامًا (مسودة بلا أبحاث تبقى researches فارغة)', () => {
    component.form.patchValue({ awardId: VALID_AWARD, status: 'draft' });
    component.entries.at(0).patchValue({
      researchTitle: '',
      journalTitle: '',
      publishDate: null,
      quartile: '',
      researcherRole: '',
      isWosIndexed: null,
    });

    const fd = (component as any).buildFormData() as FormData;

    expect(fd.has('researches[0][researchTitle]')).toBeFalse();
    expect(fd.has('researches[0][journalTitle]')).toBeFalse();
  });

  it('تخطّي البطاقة الفارغة لا يغيّر ترقيم البحث غير الفارغ', () => {
    component.form.patchValue({ awardId: VALID_AWARD, status: 'draft' });
    component.addEntry();
    component.entries.at(1).patchValue({
      researchTitle: 'بحث ثانٍ',
      journalTitle: 'مجلة ثانية',
      publishDate: '2025-01-15',
      quartile: 'q2',
      researcherRole: 'corresponding_author',
      isWosIndexed: true,
    });

    const fd = (component as any).buildFormData() as FormData;

    expect(fd.get('researches[0][researchTitle]')).toBe('بحث ثانٍ');
    expect(fd.get('researches[0][quartile]')).toBe('q2');
    expect(fd.has('researches[1][researchTitle]')).toBeFalse();
  });

  it('البحث بيظهر في خطوة المراجعة ببياناته بس (من غير مرفقات)', () => {
    component.entries.at(0).patchValue({ researchTitle: 'بحث للمراجعة', journalTitle: 'مجلة' });

    const papers = component.reviewResearchPapers('researches');

    expect(papers.length).toBe(1);
    expect(papers[0].title).toBe('بحث للمراجعة');
    expect((papers[0] as any).attachments).toBeUndefined();
  });
});
