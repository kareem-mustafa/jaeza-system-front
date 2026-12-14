import { Observable } from 'rxjs';
import { shareReplay, tap } from 'rxjs/operators';

/**
 * كاش جلسة بسيط لقوائم القراءة المتكررة (جوائز/قطاعات/أوسمة/جامعات/مستخدمون):
 * أول طلب يُبث الشبكة، والباقي يأخذ الرد نفسه من الذاكرة حتى أي كتابة
 * ناجحة تُبطل الكاش (invalidate). الخطأ لا يُخزَّن أبدًا فيُعاد الطلب.
 */
export class SessionListCache {
  private readonly entries = new Map<
    string,
    { source: Observable<unknown>; expiresAt: number }
  >();

  get<T>(key: string, factory: () => Observable<T>, ttlMs?: number): Observable<T> {
    const existing = this.entries.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return existing.source as Observable<T>;
    }
    if (existing) this.entries.delete(key);
    const shared = factory().pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
      tap({
        error: () => this.entries.delete(key),
      }),
    );
    this.entries.set(key, {
      source: shared,
      expiresAt: ttlMs ? Date.now() + ttlMs : Number.POSITIVE_INFINITY,
    });
    return shared;
  }

  invalidate(key?: string): void {
    if (key) this.entries.delete(key);
    else this.entries.clear();
  }

  /** أبطل الكاش عند نجاح أي عملية كتابة تمر عبر هذا المشغّل. */
  tapInvalidate(key?: string): <T>(source: Observable<T>) => Observable<T> {
    return <T>(source: Observable<T>) =>
      source.pipe(
        tap({
          next: () => this.invalidate(key),
        }),
      );
  }
}
