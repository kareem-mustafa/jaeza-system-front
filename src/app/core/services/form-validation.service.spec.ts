import { FormBuilder, FormGroup } from '@angular/forms';

import { FormRulesService } from './form-rules.service';
import { FormValidationService } from './form-validation.service';
import { loadFormRules } from './form-rules.test-helpers';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

/**
 * اختبارات مركّزة على:
 *  - التحقق من المسودة مقابل التقديم (أوضاع الفحص من الباك)
 *  - ربط أخطاء الباك بالحقول + ملخص الأخطاء
 *  - التركيز على أول حقل خطأ
 */
describe('FormValidationService (التحقق من المسودة/التقديم)', () => {
  let rules: FormRulesService;
  let validation: FormValidationService;
  let fb: FormBuilder;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    await loadFormRules();
    rules = TestBed.inject(FormRulesService);
    validation = TestBed.inject(FormValidationService);
    fb = TestBed.inject(FormBuilder);
  });

  const buildForm = (): FormGroup =>
    fb.group({
      email: ['', rules.validators('auth', 'email')],
      password: ['', rules.validators('auth', 'password')],
    });

  it('وضع المسودة مابيطلبش الحقول المطلوبة', () => {
    const modes = rules.validationModes;
    expect(modes['draft'].requireRequiredFields).toBeFalse();
  });

  it('وضع التقديم مابيقبلش الحقول الناقصة', () => {
    const modes = rules.validationModes;
    expect(modes['submit'].requireRequiredFields).toBeTrue();
  });

  it('validateForm يجد كل الأخطاء مرة واحدة', () => {
    const form = buildForm();
    const errors = rules.validateForm('auth', form);
    // كل الحقول المطلوبة في فورم الـauth يجب أن تظهر مرة واحدة
    const keys = errors.map((e) => e.path);
    expect(keys).toContain('email');
    expect(keys).toContain('password');
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('وضع المسودة يتجاهل الحقول المطلوبة الفارغة', () => {
    const form = buildForm();
    const errors = rules.validateForm('auth', form, {}, 'draft');
    expect(errors.length).toBe(0);
  });

  it('وضع المسودة لا يزال يمنع الصيغ غير الصحيحة', () => {
    const form = buildForm();
    form.patchValue({ email: 'not-a-university-email' });

    const errors = rules.validateForm('auth', form, {}, 'draft');
    expect(errors.map((e) => e.path)).toContain('email');
    expect(errors.map((e) => e.path)).not.toContain('password');
  });

  it('وضع التقديم يمنع الحقول المطلوبة الفارغة', () => {
    const form = buildForm();
    const errors = rules.validateForm('auth', form, {}, 'submit');
    expect(errors.map((e) => e.path)).toContain('email');
    expect(errors.map((e) => e.path)).toContain('password');
  });

  it('كل خطأ يحمل label و hint من الباك', () => {
    const form = buildForm();
    const errors = rules.validateForm('auth', form);
    for (const error of errors) {
      expect(error.label).toBeTruthy();
      expect(error.hint).toBeTruthy();
    }
  });

  it('ملخص الأخطاء يشمل كل الأخطاء وليس أول واحد فقط', () => {
    const form = buildForm();
    const summary = validation.summaryFromForm(form, 'auth');
    expect(summary.length).toBeGreaterThanOrEqual(2);
    expect(summary.map((e) => e.path)).toContain('email');
    expect(summary.map((e) => e.path)).toContain('password');
  });

  it('أخطاء الباك بتتحط على الـcontrol مع message و hint', () => {
    const form = buildForm();
    const errors = [
      {
        key: 'email',
        path: 'email',
        label: 'البريد الإلكتروني',
        message: 'البريد الإلكتروني مطلوب',
        hint: 'أدخل بريدك الجامعي…',
      },
    ];
    validation.applyToForm(form, errors);

    const control = form.get('email');
    expect(control?.hasError('server')).toBeTrue();
    const display = validation.display(control, 'auth', 'email');
    expect(display.message).toBe('البريد الإلكتروني مطلوب');
    expect(display.hint).toBe('أدخل بريدك الجامعي…');
  });

  it('يُحدَّد أول حقل خطأ بشكل صحيح', () => {
    const form = buildForm();
    form.get('email')?.markAsTouched();
    form.get('email')?.setValue('bad');
    form.get('password')?.markAsTouched();

    const first = validation.firstInvalidKey(form);
    expect(first).toBeTruthy();
  });

  it('الخطأ من الباك يتقدم على خطأ الـclient', () => {
    const form = buildForm();
    form.get('email')?.markAsTouched();
    form.get('email')?.setValue('bad');

    validation.applyToForm(form, [
      {
        key: 'email',
        path: 'email',
        label: 'البريد الإلكتروني',
        message: 'رسالة من الباك',
        hint: 'هينت من الباك',
      },
    ]);

    const display = validation.display(form.get('email'), 'auth', 'email');
    expect(display.message).toBe('رسالة من الباك');
  });
});
