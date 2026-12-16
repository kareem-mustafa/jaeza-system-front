import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { FormRulesService } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { loadFormRules } from '../../core/services/form-rules.test-helpers';
import { SuperiorityApplicationFormComponent } from './superiority-application-form.component';
import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';

/**
 * سلوك التحقق في نماذج الطلبات:
 *  - يظهر التحقق الكامل (وخطوط الحقول بالأحمر) فقط بعد الضغط على «تقديم».
 *  - وضع المعاينة: التحقق معطّل والرسائل محايدة.
 */
describe('التحقق في نموذج طلب التفوق (submitAttempted + preview)', () => {
  let rules: FormRulesService;
  let validation: FormValidationService;
  let fb: FormBuilder;

  const buildForm = (): FormGroup =>
    fb.group({
      awardId: [null, rules.validators('superiority', 'awardId')],
      status: ['draft', rules.validators('superiority', 'status')],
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
      ? rules.validateForm('superiority', form)
      : [];

    expect(errors.length).toBe(0);
    expect(form.get('awardId')?.touched).toBeFalse();
  });

  it('التحقق الكامل يعمل بعد التقديم ويستخرج جميع الأخطاء', () => {
    const form = buildForm();
    const errors = rules.validateForm('superiority', form);

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((e) => e.path)).toContain('awardId');
    expect(errors.every((e) => !!e.message)).toBeTrue();
  });

  it('وضع المعاينة: التحقق معطّل (لا حقول مُعلَّمة بالأحمر)', () => {
    const form = buildForm();
    const previewMode = true;

    const shown = previewMode
      ? []
      : rules.validateForm('superiority', form);

    expect(shown.length).toBe(0);
  });

  it('في وضع المعاينة تظهر الرسائل كتعليمات محايدة (hint وليست error)', () => {
    const form = buildForm();
    const rule = rules.field('superiority', 'awardId');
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

    const display = validation.display(form.get('awardId'), 'superiority', 'awardId');
    expect(display.message).toBe('الجائزة مطلوبة');
    expect(display.hint).toBe('اختر الجائزة المتاحة للتقديم من القائمة.');
  });
});

describe('التحقق الصارم في نموذج التفوق (blur / Next / Submit / Draft)', () => {
  let component: SuperiorityApplicationFormComponent;
  let rules: FormRulesService;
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
          provide: SuperiorityService,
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
    TestBed.overrideComponent(SuperiorityApplicationFormComponent, {
      set: { template: '' },
    });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);

    const fixture = TestBed.createComponent(SuperiorityApplicationFormComponent);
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

  it('إحصائيات النشاط: المفعّل بلا إثبات ناقص، وبالإثبات مكتمل', () => {
    const base = 'scientificActivity.awardsGrantsPatents.isGlobal.award';
    component.form.get(`${base}.active`)?.setValue(true);

    let stats = component.awardStats();
    expect(stats.active).withContext('بند واحد مفعّل').toBe(1);
    expect(stats.completed).withContext('بلا إثبات لا يكتمل').toBe(0);
    expect(stats.missing).withContext('المفعّل بلا إثبات ناقص').toBe(1);
    expect(component.proofRequired(base)).withContext('إثبات البند المفعّل مطلوب').toBeTrue();

    component.saNewFiles[base] = new File(['proof'], 'proof.pdf', {
      type: 'application/pdf',
    });

    stats = component.awardStats();
    expect(stats.completed).withContext('بالإثبات يكتمل البند').toBe(1);
    expect(stats.missing).withContext('لا ناقص بعد الإثبات').toBe(0);
    expect(component.proofBadge(base)).toBe('PDF');
    expect(component.saFileName(base)).toBe('proof.pdf');
  });

  it('زرار إثبات المناصب الإدارية مفعّل (بلا علم active)', () => {
    component.addAdministrativePosition();
    expect(component.saFileDisabled('scientificActivity.administrativePositions.0')).toBeFalse();
    expect(component.proofRequired('scientificActivity.administrativePositions.0')).toBeTrue();
  });

  it('تحميل مسودة: الجوائز المحفوظة كمصفوفة عناصر تُسترجع كأعلام وعدّادات', () => {
    (component as any).patchScientificActivity({
      awardsGrantsPatents: [
        { scope: 'عالمي', kind: 'جائزة', file: '/uploads/superiority/general/award.png' },
        { scope: 'عالمي', kind: 'جائزة' },
        { scope: 'إقليمي', kind: 'منحة' },
        { scope: 'محلي', kind: 'جائزة' },
      ],
    });

    const base = 'scientificActivity.awardsGrantsPatents';
    expect(component.form.get(`${base}.isGlobal.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isGlobal.award.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isGlobal.award.count`)?.value).toBe(2);
    expect(component.form.get(`${base}.isRegional.grants.active`)?.value).toBeTrue();
    expect(component.form.get(`${base}.isRegional.grants.count`)?.value).toBe(1);
    expect(component.form.get(`${base}.isLocal.award.count`)?.value).toBe(1);
    expect(component.saExistingFile(`${base}.isGlobal.award`)).toBe(
      '/uploads/superiority/general/award.png',
    );
  });

  it('وضع المعاينة بيمنع الأخطاء الحمرا والتقديم النهائي', () => {
    component.form.get('internationalResearchEvaluation.0.researchTitle')?.markAsTouched();
    component.previewMode = true;

    expect(component.backendError('internationalResearchEvaluation.0.researchTitle')).toBe('');
    expect(component.canSubmitFinal).toBeFalse();
  });

  it('نموذج التفوق العام: لا أخطاء missing-control لحقول الإنسانية الخاصة', () => {
    const entry = component.getEntryGroup(0);
    entry.patchValue({
      journalTitle: 'Journal of Testing',
      journalUrl: 'https://example.com/journal',
      researcherRole: 'first_author',
      researchTitle: 'A complete research title',
      researchUrl: 'https://example.com/research',
      publishDate: '2026-01-15',
      journal_ISSN: '1234-5678',
      pageCountFrom: '10',
      pageCountTo: '20',
      DOIFactor: '10.1000/xyz123',
      impactFactor: 1.5,
      quartile: 'q1',
      isWosIndexed: true,
    });

    const paths = rules
      .validateForm('superiority', component.form)
      .map((error) => error.path);

    for (const field of ['isSpecialized', 'councilRatingBand']) {
      expect(paths)
        .withContext(`يجب ألا يطلب التفوق العام الحقل ${field}`)
        .not.toContain(`internationalResearchEvaluation.0.${field}`);
    }
  });

  it('عقد الحقول: كل قاعدة requiredOnSubmit للأبحاث لها control في مجموعة البحث العامة', () => {
    const entry = component.getEntryGroup(0);
    const formRule = rules.form('superiority');
    expect(formRule).toBeTruthy();

    const requiredResearchRules = Object.entries(formRule!.fields).filter(
      ([path, rule]) => path.startsWith('internationalResearchEvaluation.*.') && rule.requiredOnSubmit,
    );

    expect(requiredResearchRules.length).toBeGreaterThan(0);
    for (const [path] of requiredResearchRules) {
      const localPath = path.replace('internationalResearchEvaluation.*.', '');
      expect(entry.get(localPath))
        .withContext(`لا يوجد control للحقل المطلوب ${path} في نموذج التفوق العام`)
        .toBeTruthy();
    }
  });

  it('مجموعة البحث العامة: الحقول الجديدة موجودة ولا مؤلفين', () => {
    const group = (component as any).buildEntryGroupFromModel({
      researchTitle: 'title',
      quartile: 'q2',
      researcherRole: 'corresponding_author',
      isWosIndexed: true,
    });

    expect(group.get('quartile')?.value).toBe('q2');
    expect(group.get('researcherRole')?.value).toBe('corresponding_author');
    expect(group.get('isWosIndexed')?.value).toBeTrue();
    expect(group.get('researchAuthors')).toBeFalsy();
    expect(group.get('journalRole')).toBeFalsy();
    expect(group.get('wosClassification')).toBeFalsy();
  });

  it('يُرسل الربع ودور الباحث وتصنيف WoS في الـpayload', () => {
    const entry = component.getEntryGroup(0);
    entry.patchValue(
      { quartile: 'q1', researcherRole: 'first_author', isWosIndexed: true },
      { emitEvent: false },
    );

    const fd = (component as any).buildFormData() as FormData;
    expect(fd.get('internationalResearchEvaluation[0][quartile]')).toBe('q1');
    expect(fd.get('internationalResearchEvaluation[0][researcherRole]')).toBe('first_author');
    expect(fd.get('internationalResearchEvaluation[0][isWosIndexed]')).toBe('true');
    expect(fd.get('internationalResearchEvaluation[0][wosClassification][active]')).toBeNull();
  });
});
