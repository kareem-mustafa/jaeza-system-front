import {
  USER_ERROR_MESSAGES,
  getUserErrorMessage,
  isExpiredError,
} from './user-error-message';

describe('user-facing error messages', () => {
  it('يعيد رسالة الـbackend كما هي (signup: الحساب موجود)', () => {
    const error: any = {
      status: 400,
      error: { message: 'البريد الإلكتروني مستخدم بالفعل' },
    };

    expect(getUserErrorMessage(error, 'تعذّر إرسال رمز التحقق إلى بريدك.')).toBe(
      'البريد الإلكتروني مستخدم بالفعل'
    );
  });

  it('يعيد رسائل validation/409 من الباك كما هي', () => {
    expect(
      getUserErrorMessage({ status: 422, error: { message: 'قيمة غير صالحة' } }, 'فشل الحفظ')
    ).toBe('قيمة غير صالحة');

    expect(
      getUserErrorMessage({
        status: 409,
        error: { message: 'اكتمل التسجيل لهذا الحساب بالفعل' },
      })
    ).toBe('اكتمل التسجيل لهذا الحساب بالفعل');
  });

  it('يعيد رسالة الباك الحرفية لكل رسائل الـstatus', () => {
    expect(
      getUserErrorMessage({ status: 403, error: { message: 'ليس لديك صلاحية لهذا الجائزة' } })
    ).toBe('ليس لديك صلاحية لهذا الجائزة');
  });

  it('يزيل الروابط من رسالة الـbackend فقط', () => {
    const message = getUserErrorMessage({
      status: 500,
      error: { message: 'boom at ' },
    });

    expect(message).not.toContain('localhost');
    expect(message).not.toBe('');
  });

  it('إذا كان الرد بلا رسالة يعيد رسالة الـstatus', () => {
    expect(getUserErrorMessage({ status: 500, error: null })).toBe(
      USER_ERROR_MESSAGES.server
    );
    expect(getUserErrorMessage({ status: 404, error: null })).toBe(
      USER_ERROR_MESSAGES.notFound
    );
    expect(getUserErrorMessage({ status: 401, error: null })).toBe(
      USER_ERROR_MESSAGES.unauthorized
    );
  });

  it('يستخدم fallback الصفحة إذا لم يوجد أي رسالة من الباك', () => {
    expect(
      getUserErrorMessage({ status: 418, error: null }, 'تعذّر حفظ البيانات. حاول مرة أخرى.')
    ).toBe('تعذّر حفظ البيانات. حاول مرة أخرى.');
  });

  it('يعيد رسالتنا إذا كان الـfallback عامًا جدًا', () => {
    expect(getUserErrorMessage({ status: 400, error: null }, 'حدث خطأ')).toBe(
      USER_ERROR_MESSAGES.generic
    );
  });

  it('لا يتهم الشبكة في فشل محلي', () => {
    const error = new Error('تعذّر حفظ البيانات');

    expect(getUserErrorMessage(error, 'فشل الحفظ')).toBe('فشل الحفظ');
    expect(getUserErrorMessage(error)).toBe(USER_ERROR_MESSAGES.generic);
  });

  it('يكشف فشل الاتصال الحقيقي', () => {
    expect(getUserErrorMessage({ status: 0, error: null })).toBe(
      USER_ERROR_MESSAGES.network
    );
    expect(getUserErrorMessage(new Error('Failed to fetch'))).toBe(
      USER_ERROR_MESSAGES.network
    );
    expect(getUserErrorMessage('Network error')).toBe(USER_ERROR_MESSAGES.network);
  });

  it('إذا أعاد الباك message فارغًا نستخدم رسالة الـstatus لا نصًا تقنيًا', () => {
    const message = getUserErrorMessage({
      status: 500,
      error: null,
      message: 'Http failure response for https://internal.example.com',
    });

    expect(message).toBe(USER_ERROR_MESSAGES.server);
    expect(message).not.toContain('internal.example.com');
  });

  it('429 يعرض «حاول تاني بعد دقيقة» دائمًا — لا نص الباك ولا كائن الخطأ', () => {
    const message = getUserErrorMessage(
      {
        status: 429,
        error: { message: 'تم استقبال عدد كبير من الطلبات في وقت قصير.' },
      },
      'تعذّر تحميل قواعد الفورمات من الباك',
    );

    expect(message).toBe('حاول تاني بعد دقيقة');
    expect(message).not.toContain('[object');
  });

  it('detects an expired token or session', () => {
    expect(isExpiredError({ status: 401, error: null })).toBeTrue();
    expect(
      isExpiredError({ status: 400, error: { message: 'Token expired' } })
    ).toBeTrue();
    expect(
      isExpiredError({ status: 400, error: { message: 'انتهت صلاحية الرمز' } })
    ).toBeTrue();
    expect(
      isExpiredError({ status: 400, error: { message: 'قيمة غير صالحة' } })
    ).toBeFalse();
  });
});
