import { parseAuthFieldErrors } from './auth-field-errors';
import { getUserErrorMessage } from './user-error-message';

/** نفس الإعدادات اللي الصفحات التلاتة بتبعتها. */
const parse = (error: unknown, fields: string[]) =>
  parseAuthFieldErrors(error, {
    fields,
    fallback: 'حصل خطأ غير متوقع',
    toMessage: getUserErrorMessage,
  });

/**
 * الأخطاء دي منقولة حرفيًا من الـbackend:
 *   middleware/validate.js  → أخطاء zod
 *   controller/global/auth.js → أخطاء الـcontrollers
 *   Validators → رسائل zod
 */
describe('parseAuthFieldErrors', () => {
  it('يوزّع أخطاء zod على الحقول ويخفي الرسالة العامة', () => {
    // POST /register/complete → 400
    const error = {
      message: 'بيانات غير صالحة',
      status: 400,
      errors: [
        '[phoneNumber]: رقم الهاتف غير صالح (يجب أن يبدأ بـ 010، 011، 012، 015 ويتبعه 8 أرقام)',
        '[NID]: الرقم القومي يجب أن يكون 14 رقماً',
        '[password]: كلمة المرور يجب أن تكون 6 أحرف على الأقل',
      ],
    };

    const result = parse(error, [
      'username',
      'fullName',
      'password',
      'phoneNumber',
      'NID',
      'college',
      'department',
    ]);

    expect(result.fields['phoneNumber']).toBe(
      'رقم الهاتف غير صالح (يجب أن يبدأ بـ 010، 011، 012، 015 ويتبعه 8 أرقام)'
    );
    expect(result.fields['NID']).toBe('الرقم القومي يجب أن يكون 14 رقماً');
    expect(result.fields['password']).toBe('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
    // كل فيلد واصله رسالته، فمفيش داعي للـbanner
    expect(result.message).toBe('');
  });

  it('يحافظ على نطاق الجامعة في رسالة البريد الإلكتروني', () => {
    // POST /register/first → 400
    const error = {
      message: 'بيانات غير صالحة',
      status: 400,
      errors: [
        '[email]: البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg',
      ],
    };

    const result = parse(error, ['email']);

    expect(result.fields['email']).toBe(
      'البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg'
    );
  });

  it('يربط رسالة الكونترولر بحقلها لما مفيش errors', () => {
    // POST /register/first → 400 { message: 'البريد الإلكتروني مستخدم بالفعل' }
    const error = {
      message: 'البريد الإلكتروني مستخدم بالفعل',
      status: 400,
    };

    const result = parse(error, ['email']);

    expect(result.fields['email']).toBe('البريد الإلكتروني مستخدم بالفعل');
    expect(result.message).toBe('');
  });

  it('يربط "البريد الإلكتروني غير مسجل" بحقل البريد', () => {
    // POST /password/forgot → 404
    const result = parse(
      { message: 'البريد الإلكتروني غير مسجل', status: 404 },
      ['email']
    );

    expect(result.fields['email']).toBe('البريد الإلكتروني غير مسجل');
    expect(result.message).toBe('');
  });

  it('يربط خطأ الرمز بحقل otp', () => {
    // POST /register/verify → 400
    expect(
      parse({ message: 'رمز التحقق غير صحيح', status: 400 }, ['otp']).fields['otp']
    ).toBe('رمز التحقق غير صحيح');

    // POST /password/reset/verify → 400
    expect(
      parse({ message: 'انتهت صلاحية الرمز، اطلب رمزًا جديدًا', status: 400 }, ['otp'])
        .fields['otp']
    ).toBe('انتهت صلاحية الرمز، اطلب رمزًا جديدًا');
  });

  it('يستخرج الحقل من رسالة تكرار Mongoose (11000)', () => {
    // controller/global/auth.js → validationMessage() بترجّع الرسالة دي
    const result = parse(
      { message: 'القيمة مسجلة بالفعل (NID)', status: 400 },
      ['username', 'fullName', 'password', 'phoneNumber', 'NID']
    );

    expect(result.fields['NID']).toBe('القيمة مسجلة بالفعل (NID)');
    expect(result.message).toBe('');
  });

  it('يربط newpassword (اسم الـbackend) بـ newPassword (اسم الـcontrol)', () => {
    // POST /password/reset → الـbackend بيبعت `newpassword` بالإنجليزي الصغير
    const result = parse(
      {
        message: 'بيانات غير صالحة',
        status: 400,
        errors: ['[newpassword]: كلمة المرور يجب أن تكون 6 أحرف على الأقل'],
      },
      ['newPassword', 'confirmPassword']
    );

    expect(result.fields['newPassword']).toBe('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
    expect(result.fields['newpassword']).toBeUndefined();
  });

  it('يخلي حقول الـbackend اللي مالها حقل ظاهر في الرسالة العامة', () => {
    // [userId] مالوش فيلد في خطوة الـOTP، فلازم يظهر في الـbanner
    const result = parse(
      {
        message: 'بيانات غير صالحة',
        status: 400,
        errors: [
          '[userId]: المعرّف غير صالح (يجب أن يكون 24 حرفاً هكساديسيمال)',
          '[otp]: رمز التحقق يجب أن يكون 6 أرقام',
        ],
      },
      ['otp']
    );

    expect(result.fields['otp']).toBe('رمز التحقق يجب أن يكون 6 أرقام');
    expect(result.fields['userId']).toBeUndefined();
    expect(result.message).toBe('المعرّف غير صالح (يجب أن يكون 24 حرفاً هكساديسيمال)');
  });

  it('يتعامل مع أخطاء Mongoose اللي بتيجي array of objects', () => {
    const result = parse(
      {
        message: 'ValidationError',
        status: 400,
        errors: [{ path: 'email', message: 'البريد الإلكتروني غير صالح' }],
      },
      ['email']
    );

    expect(result.fields['email']).toBe('البريد الإلكتروني غير صالح');
  });

  it('يخلي رسالة الدخول العامة في الـbanner مش تحت فيلد', () => {
    // POST /login → 401 (الخطأ على البريد وكلمة المرور مع بعض)
    const result = parse(
      { message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة', status: 401 },
      ['email', 'password']
    );

    expect(result.fields).toEqual({});
    expect(result.message).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة');
  });

  it('يستخدم رسالة الـfallback لو مفيش حاجة مفهومة', () => {
    const result = parse({ status: 0, error: null }, ['email', 'password']);

    expect(result.fields).toEqual({});
    expect(result.message).toBeTruthy();
  });

  it('ما بيكررش نفس الرسالة في الـbanner وفي الفيلد', () => {
    const result = parse(
      { message: 'البريد الإلكتروني مستخدم بالفعل', status: 400 },
      ['email']
    );

    expect(result.fields['email']).toBe('البريد الإلكتروني مستخدم بالفعل');
    expect(result.message).not.toContain('مستخدم بالفعل');
  });
});
