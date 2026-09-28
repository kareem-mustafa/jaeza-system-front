import {
  copyErrorPresentationMetadata,
  getComponentErrorMessage,
  getErrorPresentationKey,
  isErrorOwnedByComponent,
  isErrorPresented,
  isErrorPresentedGlobally,
  markErrorPresentationOwner,
} from './error-presentation';

describe('error presentation ownership', () => {
  it('builds a stable key from the operation and safe message', () => {
    const error: any = {
      status: 409,
      error: { code: 'DUPLICATE', message: 'لا يمكن تعيين المتقدم محكمًا على بحثه الخاص' },
      url: '/api/applications/12',
    };

    expect(
      getErrorPresentationKey(error, {
        method: 'POST',
        url: '/api/applications/12',
      })
    ).toBe(
      getErrorPresentationKey(error, {
        method: 'POST',
        url: '/api/applications/12',
      })
    );
  });

  it('replaces an API error without a message with a clear sentence', () => {
    const error: any = { status: 500, error: null, message: 'Http failure response for https://internal.example.com' };

    expect(getComponentErrorMessage(error, 'فشل تحميل')).toBe(
      'خدمة النظام غير متاحة حاليًا. حاول بعد قليل.'
    );
  });

  it('does not render a globally owned error in a component', () => {
    const error: any = { status: 500, error: { message: 'فشل الخادم' } };

    markErrorPresentationOwner(error, 'global', {
      method: 'GET',
      url: '/api/applications',
    });

    expect(isErrorPresented(error)).toBeTrue();
    expect(isErrorPresentedGlobally(error)).toBeTrue();
    expect(getComponentErrorMessage(error, 'حدث خطأ')).toBe('');
  });

  it('never leaks the backend text when a component claims an error', () => {
    const error: any = { status: 400, error: { message: 'قيمة غير صالحة' } };

    markErrorPresentationOwner(error, 'suppressed', {
      method: 'POST',
      url: '/api/profile',
    });

    const message = getComponentErrorMessage(error, 'حدث خطأ');

    expect(message).not.toContain('قيمة غير صالحة');
    expect(message).toBe('البيانات المدخلة غير صحيحة. راجع الحقول المطلوبة.');
    expect(isErrorOwnedByComponent(error)).toBeTrue();
    expect(isErrorPresented(error)).toBeTrue();
  });

  it('keeps explicitly silent errors out of global presentation', () => {
    const error: any = { status: 500, error: { message: 'خطأ صامت' } };

    markErrorPresentationOwner(error, 'silent', {
      method: 'GET',
      url: '/api/optional',
    });

    expect(isErrorPresented(error)).toBeFalse();
    expect(getComponentErrorMessage(error, 'حدث خطأ')).toBe(
      'خدمة النظام غير متاحة حاليًا. حاول بعد قليل.'
    );
    expect(isErrorOwnedByComponent(error)).toBeTrue();
  });

  it('copies ownership through AuthService-style error wrapping', () => {
    const source: any = { status: 403, error: { message: 'غير مصرح' } };
    const target: any = { message: 'غير مصرح' };

    markErrorPresentationOwner(source, 'global', {
      method: 'GET',
      url: '/api/users',
    });
    copyErrorPresentationMetadata(source, target);

    expect(getComponentErrorMessage(target, 'حدث خطأ')).toBe('');
  });
});
