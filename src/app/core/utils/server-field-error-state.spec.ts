import { USER_ERROR_MESSAGES } from './user-error-message';
import { ServerFieldErrorState } from './server-field-error-state';

describe('ServerFieldErrorState', () => {
  let state: ServerFieldErrorState;

  beforeEach(() => {
    state = new ServerFieldErrorState();
  });

  it('بيوزّع أخطاء errorsByField على الحقول', () => {
    const banner = state.apply({
      error: {
        message: 'بيانات غير صالحة',
        errorsByField: { title: 'اسم الفئة مطلوب', type: 'الجائزة مطلوبة' },
        global: [],
      },
    });

    expect(state.message('title')).toBe('اسم الفئة مطلوب');
    expect(state.message('type')).toBe('الجائزة مطلوبة');
    expect(banner).toBe('');
  });

  it('بيرجّع رسالة الـgeneral في الـbanner', () => {
    const banner = state.apply({
      error: {
        message: 'فشل الحفظ',
        errors: ['[title]: اسم الفئة مطلوب', 'permission denied'],
      },
    });

    expect(state.message('title')).toBe('اسم الفئة مطلوب');
    expect(banner).toBe('permission denied');
  });

  it('بيطابق الحقل case-insensitive', () => {
    state.apply({ errorsByField: { NID: 'الرقم القومي مطلوب' } });

    expect(state.message('nid')).toBe('الرقم القومي مطلوب');
    expect(state.message('Nid')).toBe('الرقم القومي مطلوب');
  });

  it('بيقرأ المسارات المتداخلة في الـFormArray', () => {
    state.apply({
      errorsByField: {
        'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
        'internationalResearchEvaluation.1.journalTitle': 'عنوان المجلة مطلوب',
      },
    });

    expect(
      state.message('internationalResearchEvaluation.0.journalTitle')
    ).toBe('عنوان المجلة مطلوب');
    expect(
      state.message('internationalResearchEvaluation.1.journalTitle')
    ).toBe('عنوان المجلة مطلوب');
  });

  it('clear بيشيل حقل واحد بس', () => {
    state.apply({
      errorsByField: { title: 'مطلوب', type: 'مطلوبة' },
    });

    state.clear('title');

    expect(state.message('title')).toBe('');
    expect(state.message('type')).toBe('مطلوبة');
  });

  it('clearByPrefix بيمسح عنصر واحد من الـFormArray بس', () => {
    state.apply({
      errorsByField: {
        'internationalResearchEvaluation.0.journalTitle': 'مطلوب',
        'internationalResearchEvaluation.0.year': 'مطلوب',
        'internationalResearchEvaluation.1.journalTitle': 'مطلوب',
      },
    });

    state.clearByPrefix('internationalResearchEvaluation.0');

    expect(
      state.message('internationalResearchEvaluation.0.journalTitle')
    ).toBe('');
    expect(state.message('internationalResearchEvaluation.0.year')).toBe('');
    expect(
      state.message('internationalResearchEvaluation.1.journalTitle')
    ).toBe('مطلوب');
  });

  it('clearAll بيمسح كل حاجة', () => {
    state.apply({ errorsByField: { title: 'مطلوب', type: 'مطلوبة' } });

    state.clearAll();

    expect(state.hasAny).toBe(false);
    expect(state.count).toBe(0);
    expect(state.message('title')).toBe('');
  });

  it('apply بيغسل الأخطاء القديمة', () => {
    state.apply({ errorsByField: { title: 'مطلوب' } });
    state.apply({ errorsByField: { type: 'مطلوبة' } });

    expect(state.message('title')).toBe('');
    expect(state.message('type')).toBe('مطلوبة');
    expect(state.count).toBe(1);
  });

  it('snapshot مش بيسمح تعدّل الحالة من برّه', () => {
    state.apply({ errorsByField: { title: 'مطلوب' } });

    const copy = state.snapshot();
    copy['title'] = 'تلعيب';

    expect(state.message('title')).toBe('مطلوب');
  });

  it('messages بيرجّع كل الأخطاء', () => {
    state.apply({ errorsByField: { title: 'مطلوب', type: 'مطلوبة' } });

    expect(state.messages).toEqual(['مطلوب', 'مطلوبة']);
  });

  describe('رسالة الـbanner', () => {
    it('بتفاضي لو كل الخطأ راح على حقول (عشان ما نكررش الكلام)', () => {
      const banner = state.apply({
        error: { message: 'بيانات غير صالحة', errorsByField: { title: 'مطلوب' } },
      });

      expect(banner).toBe('');
      expect(state.message('title')).toBe('مطلوب');
    });

    it('بتاخد global لو موجودة', () => {
      const banner = state.apply({
        errorsByField: { title: 'مطلوب' },
        global: ['مش مسموحلك تعدّل الفئة دي'],
      });

      expect(banner).toBe('مش مسموحلك تعدّل الفئة دي');
    });

    it('بتاخد message الـcontroller لو مبعتش errors خالص', () => {
      const banner = state.apply(
        { status: 400, error: { success: false, message: 'فشل حذف الفئة' } },
        'فشل الحفظ'
      );

      expect(banner).toBe('فشل حذف الفئة');
    });

    it('بتستخدم رسالة الـstatus بدل الـfallback لو الـbackend مبعتش حاجة', () => {
      const banner = state.apply({ status: 500 }, 'فشل تحميل البيانات');

      expect(banner).toBe(USER_ERROR_MESSAGES.server);
    });

    it('بتترجم خطأ الشبكة لرسالة مفهومة', () => {
      const banner = state.apply({}, 'فشل تحميل البيانات');

      expect(banner).toBe(USER_ERROR_MESSAGES.network);
    });

    it('بتdeal مع خطأ transport', () => {
      const banner = state.apply(
        { status: 0, error: new ProgressEvent('error') },
        'فشل الحفظ'
      );

      expect(banner.length).toBeGreaterThan(0);
    });
  });
});
