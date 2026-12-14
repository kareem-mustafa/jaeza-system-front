interface Envelope<T> {
  success?: boolean;
  data?: T;
}

const incomplete = (context: string): Error =>
  new Error(`لم تكتمل ${context} من الخادم، يُرجى المحاولة مرة أخرى.`);

/** يرجع `data` فقط لو الرد مكتمل؛ غير كده يرمي خطأ بدل ما الصفحة تعرض بيانات ناقصة. */
export function unwrap<T>(
  res: Envelope<T> | null | undefined,
  context = 'البيانات',
): T {
  if (!res || res.success === false || res.data === undefined || res.data === null) {
    throw incomplete(context);
  }
  return res.data;
}

export function unwrapList<T>(
  res: Envelope<T[]> | null | undefined,
  context = 'القائمة',
): T[] {
  const data = unwrap(res, context);
  if (!Array.isArray(data)) throw incomplete(context);
  return data;
}

export function unwrapProp<T>(
  res: Envelope<unknown> | null | undefined,
  prop: string,
  context = 'البيانات',
): T {
  const data = unwrap<Record<string, unknown>>(
    res as Envelope<Record<string, unknown>> | null | undefined,
    context,
  );
  const value = data[prop];
  if (value === undefined || value === null) throw incomplete(context);
  return value as T;
}
