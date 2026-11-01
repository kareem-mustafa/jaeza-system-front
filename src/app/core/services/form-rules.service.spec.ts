import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

import { FormRulesService } from './form-rules.service';
import { FORM_RULES_FIXTURE } from './form-rules.fixture';
import { loadFormRules } from './form-rules.test-helpers';

/**
 * اختبارات مركّزة على القواعد القادمة من الباك:
 *  - عدد المحكّمين (3 نشطين + استبدال مسموح)
 *  - أوضاع الفحص (مسودة / تقديم)
 *  - حالات المحكّم (تسميات + ألوان + انتقالات)
 *  - أنواع الأنشطة المجتمعية والمناصب
 */
describe('FormRulesService (قواعد الباك)', () => {
  let service: FormRulesService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
    });
    await loadFormRules();
    service = TestBed.inject(FormRulesService);
  });

  // ─────────────── 1) عدد المحكّمين + الاستبدال ───────────────
  describe('عدد المحكّمين', () => {
    it('العدد المطلوب 3 محكّمين نشطين بالضبط', () => {
      expect(service.judgesCount).toBe(3);
    });

    it('قاعدة تعيين المحكّمين تسمح بالاستبدال وتحدد العدد النشط', () => {
      const form = service.form('judgeAssignment');
      const rule = service.field('judgeAssignment', 'judgeIds');
      // ✅ التفوق: من 1 إلى 3 (أقل من 3 مسموح، لكن محكّم واحد على الأقل)
      expect(rule?.minItems).toBe(1);
      expect(rule?.maxItems).toBe(3);
      expect((form as unknown as { activeJudgesCount: number }).activeJudgesCount).toBe(3);
      expect(
        (form as unknown as { replacementAllowed: boolean }).replacementAllowed
      ).toBeTrue();
    });

    it('قاعدة النشر العلمي: محكّم واحد بالضبط (قسم مختلف)', () => {
      const rule = service.field('scientificPublishingJudgeAssignment', 'judgeIds');
      expect(rule?.minItems).toBe(1);
      expect(rule?.maxItems).toBe(1);
      expect(service.scientificPublishingJudgesCount).toBe(1);
    });

    it('قواعد تعيين المحكّمين: النطاق يقرأ من الباك (غير مكتوب يدويًا)', () => {
      const superiority = service.judgeAssignmentRules('superiority');
      // ✅ التفوق: من 1 لـ 3 — أقل من 3 مسموح
      expect(superiority.min).toBe(1);
      expect(superiority.max).toBe(3);
      expect(superiority.recommended).toBe(3);
      expect(superiority.isExact).toBeFalse();
      expect(superiority.countMessage).toContain('3');

      const scientific = service.judgeAssignmentRules('scientificPublishing');
      expect(scientific.min).toBe(1);
      expect(scientific.max).toBe(1);
      expect(scientific.isExact).toBeTrue();
      expect(scientific.countMessage).toBeTruthy();
    });

    it('isBelowRecommended يميّز العدد الناقص عن المستهدف', () => {
      const superiority = service.judgeAssignmentRules('superiority');
      expect(superiority.isBelowRecommended(2)).toBeTrue();
      expect(superiority.isBelowRecommended(3)).toBeFalse();
    });

    it('هناك حقل لسبب الاستبدال برسالة وتلميح من الباك', () => {
      const reason = service.field('judgeAssignment', 'reason');
      expect(reason).toBeTruthy();
      expect(service.message('judgeAssignment', 'reason', 'required')).toBeTruthy();
      expect(service.hint('judgeAssignment', 'reason')).toContain('استبدال');
    });

    it('رسالة عدد المحكّمين تتولّد من القاعدة (غير مكتوبة يدويًا)', () => {
      const message = service.judgeAssignmentRules('superiority').countMessage;
      expect(message).toContain('3');
    });
  });

  // ─────────────── 2) أوضاع الفحص: مسودة / تقديم ───────────────
  describe('أوضاع الفحص', () => {
    it('في وضع مسودة ووضع تقديم', () => {
      const modes = service.validationModes;
      expect(Object.keys(modes)).toContain('draft');
      expect(Object.keys(modes)).toContain('submit');
    });

    it('المسودة تسمح بنقص الحقول، والتقديم لا', () => {
      const modes = service.validationModes;
      expect(modes['draft'].requireRequiredFields).toBeFalse();
      expect(modes['draft'].enforceFormats).toBeTrue();
      expect(modes['draft'].requireFiles).toBeFalse();
      expect(modes['submit'].requireRequiredFields).toBeTrue();
      expect(modes['submit'].enforceFormats).toBeTrue();
      expect(modes['submit'].requireFiles).toBeTrue();
    });

    it('كل وضع له وصف يوضّح للمستخدم الفرق', () => {
      const modes = service.validationModes;
      expect(modes['draft'].label).toBeTruthy();
      expect(modes['draft'].description).toBeTruthy();
      expect(modes['submit'].label).toBeTruthy();
      expect(modes['submit'].description).toBeTruthy();
    });
  });

  // ─────────────── 3) حالات المحكّم ───────────────
  describe('حالات تقدّم المحكّم وحكمه', () => {
    it('تسميات وألوان حالات الحكم قادمة من الباك', () => {
      expect(service.judgmentStatus?.values.length).toBeGreaterThan(0);
      const value = service.judgmentStatus!.values[0];
      expect(service.judgmentStatusLabel(value)).toBeTruthy();
      expect(service.judgmentStatusColor(value)).toBeTruthy();
    });

    it('انتقالات حالة الحكم متاحة من الباك', () => {
      const value = service.judgmentStatus!.values[0];
      const transition = service.judgmentStatusTransition(value);
      expect(transition).toBeTruthy();
      expect(transition!.action).toBeTruthy();
      expect(transition!.description).toBeTruthy();
      expect(transition!.next).toBeDefined();
    });

    it('حالات تقدّم المحكّم (بدأ/أنهى) متاحة من الباك', () => {
      expect(service.judgeProgress?.values.length).toBeGreaterThan(0);
      const value = service.judgeProgress!.values[0];
      expect(service.judgeProgressLabel(value)).toBeTruthy();
      expect(service.judgeProgressColor(value)).toBeTruthy();
      expect(service.judgeProgressTransition(value)).toBeTruthy();
    });
  });

  // ─────────────── 4) الأنشطة المجتمعية والمناصب ───────────────
  describe('الأنشطة المجتمعية والمناصب', () => {
    it('قائمة أنواع الأنشطة قادمة من الباك', () => {
      expect(service.communityActivityTitles.length).toBeGreaterThan(0);
      expect(
        service.communityActivityTitles.includes(
          service.administrativePositionParent
        )
      ).toBeTrue();
    });

    it('قائمة المناصب الإدارية قادمة من الباك', () => {
      expect(service.administrativePositions.length).toBeGreaterThan(0);
    });

    it('قاعدة المنصب الإداري: مطلوب فقط مع «مناصب إدارية» + ملف الإثبات ظاهر دائمًا', () => {
      const rule = service.field(
        'superiority',
        'scientificActivity.communityActivities.administrativePosition'
      );
      expect(rule?.requiredWhen?.value).toBe(
        service.administrativePositionParent
      );

      const pdf = service.field(
        'superiority',
        'scientificActivity.communityActivities.pdf'
      );
      expect(pdf?.alwaysVisible).toBeTrue();
    });

    it('يكون المنصب الإداري إلزاميًا فقط عندما يكون نوع النشاط «مناصب إدارية»', () => {
      const builder = TestBed.inject(FormBuilder);
      const activity = builder.group({
        title: [service.administrativePositionParent],
        administrativePosition: [''],
      });
      const form = builder.group({
        scientificActivity: builder.group({
          communityActivities: builder.array([activity]),
        }),
      });
      const path =
        'scientificActivity.communityActivities.0.administrativePosition';

      expect(service.validateForm('superiority', form).some((e) => e.path === path)).toBeTrue();

      activity.patchValue({ title: 'الأنشطة الجامعية' });
      expect(service.validateForm('superiority', form).some((e) => e.path === path)).toBeFalse();
    });
  });

  // ─────────────── 5) الفاليديشن بيبني من القواعد ───────────────
  describe('بناء التحقّق (الـvalidation) من القواعد', () => {
    let fb: FormBuilder;

    beforeEach(() => {
      fb = TestBed.inject(FormBuilder);
    });

    it('الرقم القومي يُفحص بنمط الباك (14 رقم)', () => {
      const control = fb.control('', service.validators('auth', 'NID'));
      control.setValue('123');
      expect(control.invalid).toBeTrue();
      control.setValue('29801011234567');
      expect(control.valid).toBeTrue();
    });

    it('البريد الجامعي يُفحص بنمط الباك', () => {
      const control = fb.control('', service.validators('auth', 'email'));
      control.setValue('someone@gmail.com');
      expect(control.invalid).toBeTrue();
      control.setValue('name@svu.edu.eg');
      expect(control.valid).toBeTrue();
    });

    it('كلمة المرور: الحد الأدنى من الباك', () => {
      const control = fb.control('', service.validators('auth', 'password'));
      control.setValue('123');
      expect(control.invalid).toBeTrue();
      control.setValue('123456');
      expect(control.valid).toBeTrue();
    });

    it('رسالة الخطأ قادمة من الباك (وليست من الـcomponent)', () => {
      const control = fb.control('', service.validators('auth', 'email'));
      control.setValue('bad');
      control.markAsTouched();
      const message = service.errorMessage('auth', 'email', 'pattern');
      expect(message).toContain('svu.edu.eg');
    });
  });
});
