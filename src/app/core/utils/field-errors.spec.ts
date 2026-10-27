import {
  parseFieldErrors,
  normalizeFieldPath,
  rootFieldOf,
  arrayIndexOfPath,
  filterPathsByIndex,
} from './field-errors';

describe('parseFieldErrors', () => {
  it('يقرأ errorsByField من validate.js الجديد', () => {
    const parsed = parseFieldErrors({
      status: 400,
      error: {
        success: false,
        message: 'بيانات غير صالحة',
        errors: [
          '[email]: البريد الإلكتروني مطلوب',
          '[NID]: الرقم القومي مطلوب',
        ],
        errorsByField: {
          email: 'البريد الإلكتروني مطلوب',
          NID: 'الرقم القومي مطلوب',
        },
        global: [],
      },
    });

    expect(parsed.fields).toEqual({
      email: 'البريد الإلكتروني مطلوب',
      NID: 'الرقم القومي مطلوب',
    });
    expect(parsed.global).toBe('');
  });

  it('يقرأ errorsByField من مستوى الـerror نفسه (AuthError)', () => {
    const parsed = parseFieldErrors({
      message: 'فشل',
      status: 400,
      errorsByField: { college: 'الكلية مطلوبة' },
    });

    expect(parsed.fields).toEqual({ college: 'الكلية مطلوبة' });
  });

  it('يقرأ الشكل القديم: مصفوفة نصوص "[field]: message"', () => {
    const parsed = parseFieldErrors({
      error: { errors: ['[email]: البريد الإلكتروني غير صالح'] },
    });

    expect(parsed.fields).toEqual({ email: 'البريد الإلكتروني غير صالح' });
  });

  it('يحافظ على المسار المتداخل كامل (لا أول جزء فقط)', () => {
    const parsed = parseFieldErrors({
      errors: [
        '[internationalResearchEvaluation.0.journalTitle]: عنوان المجلة مطلوب',
        '[internationalResearchEvaluation.0.financialDetails.payment.currency]: العملة مطلوبة',
      ],
    });

    expect(parsed.fields).toEqual({
      'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
      'internationalResearchEvaluation.0.financialDetails.payment.currency':
        'العملة مطلوبة',
    });
  });

  it('يقرأ أخطاء Mongoose كمصفوفة كائنات', () => {
    const parsed = parseFieldErrors({
      error: {
        errors: [
          { path: 'email', message: 'البريد مطلوب' },
        ],
      },
    });

    expect(parsed.fields).toEqual({
      email: 'البريد مطلوب',
    });
  });

  it('يقرأ خريطة حقل/رسالة', () => {
    expect(
      parseFieldErrors({ errors: { email: 'البريد مطلوب' } }).fields
    ).toEqual({ email: 'البريد مطلوب' });

    expect(
      parseFieldErrors({ errors: { email: ['أول', 'ثاني'] } }).fields
    ).toEqual({ email: 'أول' });

    expect(
      parseFieldErrors({ errors: { email: { message: 'البريد مطلوب' } } }).fields
    ).toEqual({ email: 'البريد مطلوب' });
  });

  it('يحوّل رسائل root في errors إلى general', () => {
    const parsed = parseFieldErrors({
      errors: ['[email]: البريد مطلوب', 'خطأ عام في الطلب'],
    });

    expect(parsed.fields).toEqual({ email: 'البريد مطلوب' });
    expect(parsed.global).toBe('خطأ عام في الطلب');
  });

  it('يقرأ global من الـbackend', () => {
    const parsed = parseFieldErrors({
      errors: [],
      errorsByField: {},
      global: ['سبب الرفض مطلوب', 'خطأ آخر'],
    });

    expect(parsed.global).toBe('سبب الرفض مطلوب، خطأ آخر');
  });

  it('يقرأ global عندما يُرسله الـbackend نصًا واحدًا لا مصفوفة', () => {
    // هذا الشكل الذي يعيده `validate.js` فعليًا
    const parsed = parseFieldErrors({
      errors: [],
      errorsByField: { title: 'العنوان مطلوب' },
      global: 'لا يمكن الحفظ حاليًا',
    });

    expect(parsed.global).toBe('لا يمكن الحفظ حاليًا');
    expect(parsed.fields).toEqual({ title: 'العنوان مطلوب' });
  });

  it('يقرأ global النصي جوه body الـHTTP', () => {
    const parsed = parseFieldErrors({
      error: {
        errors: [],
        errorsByField: {},
        global: 'الخدمة غير متاحة',
      },
    });

    expect(parsed.global).toBe('الخدمة غير متاحة');
  });

  it('يتجاهل global الفارغة', () => {
    expect(parseFieldErrors({ errorsByField: {}, global: '   ' }).global).toBe('');
  });

  it('يترجم رسايل Zod v4 الإنجليزية إلى العربي', () => {
    const parsed = parseFieldErrors({
      errors: [
        '[title]: Invalid input: expected string, received undefined',
        '[age]: Invalid input: expected number, received string',
        '[tags]: Invalid input: expected array, received string',
        '[flag]: Invalid input: expected boolean, received string',
      ],
    });

    expect(parsed.fields['title']).toBe('هذه القيمة مطلوبة');
    expect(parsed.fields['age']).toBe('يجب أن تكون رقم (المُرسَل نص)');
    expect(parsed.fields['tags']).toBe('يجب أن تكون قائمة (المُرسَل نص)');
    expect(parsed.fields['flag']).toBe(
      'يجب أن تكون قيمة صحيحة أو خاطئة (المُرسَل نص)'
    );
  });

  it('يترجم خطأ الـenum في Zod v4', () => {
    const parsed = parseFieldErrors({
      errors: ['[status]: Invalid option: expected one of "open"|"closed"'],
    });

    expect(parsed.fields['status']).toBe(
      'القيمة غير مسموح بها. القيم المتاحة: open، closed'
    );
  });

  it('يترك الرسايل العربية كما هي', () => {
    const parsed = parseFieldErrors({
      errors: ['[email]: البريد الإلكتروني غير صالح'],
    });

    expect(parsed.fields['email']).toBe('البريد الإلكتروني غير صالح');
  });

  it('لا يأخذ أول رسالتين للحقل نفسه، الأدق هو الذي يظهر', () => {
    const parsed = parseFieldErrors({
      errors: [
        '[email]: البريد الإلكتروني غير صالح',
        '[email]: البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg',
      ],
    });

    expect(Object.keys(parsed.fields)).toEqual(['email']);
    expect(parsed.fields['email']).toBe('البريد الإلكتروني غير صالح');
  });

  it('يتعامل مع error ليس object من غير أن يقع', () => {
    const empty = { fields: {}, hints: {}, list: [], global: '' };
    expect(parseFieldErrors(null)).toEqual(empty);
    expect(parseFieldErrors('نص')).toEqual(empty);
    expect(parseFieldErrors(undefined)).toEqual(empty);
  });
});

describe('normalizeFieldPath', () => {
  it('يوحّد الأقواس المربّعة بنقط', () => {
    expect(normalizeFieldPath('internationalResearchEvaluation[0][journalTitle]')).toBe(
      'internationalResearchEvaluation.0.journalTitle'
    );
  });

  it('يشيل root والقطع الفارغة', () => {
    expect(normalizeFieldPath('root')).toBe('');
    expect(normalizeFieldPath('.email')).toBe('email');
    expect(normalizeFieldPath('email.')).toBe('email');
  });

  it('لا يغلّف المسار بالنقاط إذا كان أصلًا بالنقاط', () => {
    expect(normalizeFieldPath('a.0.b')).toBe('a.0.b');
  });
});

describe('rootFieldOf', () => {
  it('يُرجِع أول جزء في المسار', () => {
    expect(rootFieldOf('internationalResearchEvaluation.0.journalTitle')).toBe(
      'internationalResearchEvaluation'
    );
    expect(rootFieldOf('email')).toBe('email');
  });
});

describe('arrayIndexOfPath', () => {
  it('يلاقي رقم عنصر الـFormArray', () => {
    expect(arrayIndexOfPath('internationalResearchEvaluation.2.journalTitle')).toBe(2);
    expect(arrayIndexOfPath('internationalResearchEvaluation[3].journalTitle')).toBe(3);
  });

  it('يرجع null إذا لم يوجد مصفوفة', () => {
    expect(arrayIndexOfPath('email')).toBeNull();
  });
});

describe('filterPathsByIndex', () => {
  it('يفلتر الحقول حسب العنصر ويشيل البادئة', () => {
    const fields = {
      'internationalResearchEvaluation.0.journalTitle': 'عنوان المجلة مطلوب',
      'internationalResearchEvaluation.0.financialDetails.payment.currency': 'العملة مطلوبة',
      'internationalResearchEvaluation.1.journalTitle': 'عنوان المجلة مطلوب',
      awardId: 'المعرّف مطلوب',
    };

    expect(filterPathsByIndex(fields, 0)).toEqual({
      journalTitle: 'عنوان المجلة مطلوب',
      'financialDetails.payment.currency': 'العملة مطلوبة',
      awardId: 'المعرّف مطلوب',
    });
  });

  it('يعمل مع المسارات بالأقواس المربّعة', () => {
    const fields = {
      'internationalResearchEvaluation[1][journalTitle]': 'عنوان المجلة مطلوب',
    };

    expect(filterPathsByIndex(fields, 1)).toEqual({
      journalTitle: 'عنوان المجلة مطلوب',
    });
  });
});
