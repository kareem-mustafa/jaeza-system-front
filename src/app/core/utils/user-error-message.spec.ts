import {
  USER_ERROR_MESSAGES,
  getUserErrorMessage,
  isExpiredError,
} from './user-error-message';

describe('user-facing error messages', () => {
  it('never shows the raw backend text', () => {
    const error: any = {
      status: 400,
      error: { message: 'E11000 duplicate key error collection: users.email' },
    };

    const message = getUserErrorMessage(error, 'فشل الحفظ');

    expect(message).not.toContain('E11000');
    expect(message).toBe(USER_ERROR_MESSAGES.duplicate);
  });

  it('maps a known backend case to a clear Arabic sentence', () => {
    const error: any = {
      status: 409,
      error: { message: 'Email already exists' },
    };

    expect(getUserErrorMessage(error)).toContain('البريد الإلكتروني مسجّل من قبل');
  });

  it('uses the page fallback when the failure type is unknown', () => {
    const error: any = { status: 418, error: { message: 'something odd' } };

    expect(getUserErrorMessage(error, 'تعذّر حفظ البيانات. حاول مرة أخرى.')).toBe(
      'تعذّر حفظ البيانات. حاول مرة أخرى'
    );
  });

  it('maps a rejected value to a clear data message', () => {
    const error: any = { status: 400, error: { message: 'قيمة غير صالحة' } };

    expect(getUserErrorMessage(error, 'فشل الحفظ')).toBe(
      USER_ERROR_MESSAGES.invalidData
    );
  });

  it('does not blame the network for a local failure', () => {
    const error = new Error('تعذّر حفظ البيانات');

    expect(getUserErrorMessage(error, 'فشل الحفظ')).toBe('فشل الحفظ');
    expect(getUserErrorMessage(error)).toBe(USER_ERROR_MESSAGES.generic);
  });

  it('replaces a vague fallback with a clear generic message', () => {
    const error: any = { status: 400, error: null, message: 'Bad Request' };

    expect(getUserErrorMessage(error, 'حدث خطأ')).toBe(
      USER_ERROR_MESSAGES.generic
    );
  });

  it('detects transport failures', () => {
    expect(getUserErrorMessage({ status: 0, error: null })).toBe(
      USER_ERROR_MESSAGES.network
    );
    expect(
      getUserErrorMessage(new Error('Failed to fetch'))
    ).toBe(USER_ERROR_MESSAGES.network);
  });

  it('maps server failures without exposing the status text', () => {
    const message = getUserErrorMessage({
      status: 503,
      error: { message: 'Service Unavailable' },
    });

    expect(message).toBe(USER_ERROR_MESSAGES.server);
  });

  it('ignores URLs and stack-like text in the backend payload', () => {
    const message = getUserErrorMessage({
      status: 500,
      error: { message: 'boom at http://localhost:3000/api/auth/login' },
    });

    expect(message).not.toContain('localhost');
    expect(message).toBe(USER_ERROR_MESSAGES.server);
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
