import {
  getRetryAfterSeconds,
  getSafeErrorMessage,
  normalizeHttpError,
  sanitizeErrorMessage,
} from './error-message';

describe('error-message utilities', () => {
  it('extracts a backend message and removes URLs', () => {
    const error = {
      error: {
        message: 'تعذر حفظ البيانات https://api.example.com/internal',
      },
    };

    expect(getSafeErrorMessage(error)).toBe('تعذر حفظ البيانات');
  });

  it('keeps the university domain inside a backend email rule', () => {
    // الرسالة هذه قادمة حرفيًا من `validators/authValidators.js`.
    // إذا أُزيل نطاق الجامعة فلن يعرف المستخدم ما المطلوب منه.
    const rule =
      'البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg';

    expect(sanitizeErrorMessage(rule)).toBe(rule);
  });

  it('keeps the university domain inside field validation errors', () => {
    const error = {
      status: 400,
      error: {
        message: 'بيانات غير صالحة',
        errors: [
          '[email]: البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg',
        ],
      },
    };

    const normalized: any = normalizeHttpError(error);

    expect(normalized.error.errors[0]).toBe(
      '[email]: البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg'
    );
  });

  it('redacts non-http URL schemes as well', () => {
    const error = {
      error: {
        message: 'تعذر فتح الملف file:///private/report.pdf',
      },
    };

    expect(getSafeErrorMessage(error)).toBe('تعذر فتح الملف');
  });

  it('supports nested backend message shapes', () => {
    const error = {
      error: {
        data: {
          message: 'البيانات غير صحيحة',
        },
      },
    };

    expect(getSafeErrorMessage(error)).toBe('البيانات غير صحيحة');
  });

  it('uses the required fallback for transport errors', () => {
    const error = {
      status: 500,
      message: 'Http failure response for /api: 500',
      error: null,
    };

    expect(getSafeErrorMessage(error)).toBe('حدث خطأ');
  });

  it('keeps the Arabic backend message instead of the error code', () => {
    const error = {
      status: 400,
      error: {
        success: false,
        code: 'INCOMPLETE_PENDING',
        message: 'بيانات الطلب غير مكتملة لتحويله إلى معلّق.',
        hint: 'يُرجى إكمال الحقول والملفات المطلوبة ثم إعادة المحاولة.',
        errors: [
          {
            code: 'AT_LEAST_ONE_ENTRY',
            field: 'researches',
            message: 'يجب إضافة بحث واحد على الأقل',
            hint: 'يُرجى إضافة بحث واحد على الأقل قبل تقديم الطلب.',
          },
        ],
        errorsByField: { researches: 'يجب إضافة بحث واحد على الأقل' },
      },
    };

    expect(getSafeErrorMessage(error)).toBe(
      'بيانات الطلب غير مكتملة لتحويله إلى معلّق.'
    );

    const normalized: any = normalizeHttpError(error);
    expect(normalized.error.message).toBe(
      'بيانات الطلب غير مكتملة لتحويله إلى معلّق.'
    );
    expect(normalized.error.hint).toBe(
      'يُرجى إكمال الحقول والملفات المطلوبة ثم إعادة المحاولة.'
    );
  });

  it('maps any 429 to the fixed Arabic message, never an object', () => {
    const error: any = {
      status: 429,
      error: { message: 'RATE_LIMITED' },
    };

    expect(getSafeErrorMessage(error)).toBe('حاول تاني بعد دقيقة');

    const normalized: any = normalizeHttpError(error);
    expect(normalized.message).toBe('حاول تاني بعد دقيقة');
    expect(normalized.message).not.toContain('[object');
  });

  it('reads Retry-After from HttpHeaders-like and plain headers and the body', () => {
    expect(
      getRetryAfterSeconds({ status: 429, headers: { get: () => '45' } }),
    ).toBe(45);
    expect(
      getRetryAfterSeconds({ status: 429, headers: { 'retry-after': '30' } }),
    ).toBe(30);
    expect(
      getRetryAfterSeconds({ status: 429, error: { retryAfter: 12 } }),
    ).toBe(12);
    expect(getRetryAfterSeconds({ status: 500, error: null })).toBe(0);
  });

  it('normalizes messages without removing structured field errors', () => {
    const error: any = {
      error: {
        errors: {
          title: ['العنوان غير صالح https://internal.example.com'],
        },
      },
    };

    const normalized: any = normalizeHttpError(error);

    expect(normalized.error.errors.title[0]).toBe('العنوان غير صالح');
    expect(normalized.message).toBe('العنوان غير صالح');
  });
});
