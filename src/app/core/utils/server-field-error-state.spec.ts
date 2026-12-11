import { USER_ERROR_MESSAGES } from './user-error-message';
import { ServerFieldErrorState } from './server-field-error-state';

describe('ServerFieldErrorState', () => {
  let state: ServerFieldErrorState;

  beforeEach(() => {
    state = new ServerFieldErrorState();
  });

  it('يوزّع أخطاء errorsByField على الحقول', () => {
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

  it('يُرجِع رسالة الـgeneral في الـbanner', () => {
    const banner = state.apply({
      error: {
        message: 'فشل الحفظ',
        errors: ['[title]: اسم الفئة مطلوب', 'permission denied'],
      },
    });

    expect(state.message('title')).toBe('اسم الفئة مطلوب');
    expect(banner).toBe('permission denied');
  });

  it('يطابق الحقل case-insensitive', () => {
    state.apply({ errorsByField: { NID: 'الرقم القومي مطلوب' } });

    expect(state.message('nid')).toBe('الرقم القومي مطلوب');
    expect(state.message('Nid')).toBe('الرقم القومي مطلوب');
  });

  it('يقرأ المسارات المتداخلة في الـFormArray', () => {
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

  it('clear يزيل حقلًا واحدًا فقط', () => {
    state.apply({
      errorsByField: { title: 'مطلوب', type: 'مطلوبة' },
    });

    state.clear('title');

    expect(state.message('title')).toBe('');
    expect(state.message('type')).toBe('مطلوبة');
  });

  it('clearByPrefix يمسح عنصرًا واحدًا من الـFormArray فقط', () => {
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

  it('clearAll يمسح كل شيء', () => {
    state.apply({ errorsByField: { title: 'مطلوب', type: 'مطلوبة' } });

    state.clearAll();

    expect(state.hasAny).toBe(false);
    expect(state.count).toBe(0);
    expect(state.message('title')).toBe('');
  });

  it('apply يغسل الأخطاء القديمة', () => {
    state.apply({ errorsByField: { title: 'مطلوب' } });
    state.apply({ errorsByField: { type: 'مطلوبة' } });

    expect(state.message('title')).toBe('');
    expect(state.message('type')).toBe('مطلوبة');
    expect(state.count).toBe(1);
  });

  it('snapshot لا يسمح بتعديل الحالة من الخارج', () => {
    state.apply({ errorsByField: { title: 'مطلوب' } });

    const copy = state.snapshot();
    copy['title'] = 'تزوير';

    expect(state.message('title')).toBe('مطلوب');
  });

  it('messages تُرجِع كل الأخطاء', () => {
    state.apply({ errorsByField: { title: 'مطلوب', type: 'مطلوبة' } });

    expect(state.messages).toEqual(['مطلوب', 'مطلوبة']);
  });

  describe('رسالة الـbanner', () => {
    it('يختفي إذا ذهب الخطأ إلى حقول (لكيلا نكرر الكلام)', () => {
      const banner = state.apply({
        error: { message: 'بيانات غير صالحة', errorsByField: { title: 'مطلوب' } },
      });

      expect(banner).toBe('');
      expect(state.message('title')).toBe('مطلوب');
    });

    it('تأخذ global إن وُجدت', () => {
      const banner = state.apply({
        errorsByField: { title: 'مطلوب' },
        global: ['لا يُسمح لك بتعديل هذه الفئة'],
      });

      expect(banner).toBe('لا يُسمح لك بتعديل هذه الفئة');
    });

    it('تأخذ message الـcontroller إذا لم يُرسل errors إطلاقًا', () => {
      const banner = state.apply(
        { status: 400, error: { success: false, message: 'فشل حذف الفئة' } },
        'فشل الحفظ'
      );

      expect(banner).toBe('فشل حذف الفئة');
    });

    it('تستخدم رسالة الـstatus بدل الـfallback إذا لم يرسل الـbackend شيئًا', () => {
      const banner = state.apply({ status: 500 }, 'فشل تحميل البيانات');

      expect(banner).toBe(USER_ERROR_MESSAGES.server);
    });

    it('ترجم خطأ الشبكة لرسالة مفهومة', () => {
      const banner = state.apply({}, 'فشل تحميل البيانات');

      expect(banner).toBe(USER_ERROR_MESSAGES.network);
    });

    it('تتعامل مع خطأ transport', () => {
      const banner = state.apply(
        { status: 0, error: new ProgressEvent('error') },
        'فشل الحفظ'
      );

      expect(banner.length).toBeGreaterThan(0);
    });
  });
});
