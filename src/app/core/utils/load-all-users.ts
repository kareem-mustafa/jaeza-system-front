import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { AuthService } from '../services/auth.service';
import { GetAllUsersResponse, User } from '../models/auth';

/**
 * تحويل أي مصدر بيانات إلى مصدر «لا يفشل أبدًا»: عند الخطأ يبعث القيمة
 * الاحتياطية — لاستخدامه داخل forkJoin الكتلة الواحدة بحيث لا يُسقط فشل
 * مصدر جانبي (كروت إحصاء مثلًا) عرضَ البيانات الأساسية.
 */
export function settled<T>(source: Observable<T>, fallback: T): Observable<T> {
  return source.pipe(catchError(() => of(fallback)));
}

/**
 * كل صفحات المستخدمين (بدور) بالتوازي: الصفحة الأولى تكشف عدد الصفحات
 * ثم تُجلب البقية دفعة واحدة (كانت متسلسلة صفحةً صفحة في النسخ القديمة).
 */
export function loadAllUsers(
  authService: AuthService,
  role: 'applicant' | 'judge',
): Observable<User[]> {
  return authService.getAllUsers(1, 100, role).pipe(
    switchMap((first) => {
      const users = first.users || [];
      const pages = Math.min(Math.max(first.pages || 1, 1), 10);
      if (pages <= 1 || users.length < 100) return of(users);
      const rest = Array.from({ length: pages - 1 }, (_, i) =>
        authService
          .getAllUsers(i + 2, 100, role)
          .pipe(
            catchError(() =>
              of({ success: true, total: 0, page: i + 2, pages: 1, users: [] } as GetAllUsersResponse),
            ),
          ),
      );
      return forkJoin(rest).pipe(
        map((responses) => [...users, ...responses.flatMap((res) => res.users || [])]),
      );
    }),
    catchError(() => of([] as User[])),
  );
}
