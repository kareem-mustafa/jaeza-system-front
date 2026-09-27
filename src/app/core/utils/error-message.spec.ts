import {
  getSafeErrorMessage,
  normalizeHttpError,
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
      message: 'Http failure response for http://localhost:3000/api: 500',
      error: null,
    };

    expect(getSafeErrorMessage(error)).toBe('حدث خطأ');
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
