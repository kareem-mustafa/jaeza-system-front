import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  forwardRef,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  switchMap,
  takeUntil,
} from 'rxjs/operators';

import { AuthorService } from '../../core/services/author.service';
import { Author } from '../../core/models/author';
import { authorLabel, UNKNOWN_AUTHOR_LABEL } from '../../core/utils/author-display';

/**
 * ✅ Author multi-select (shared) — قابل لإعادة الاستخدام
 * ------------------------------------------------------------
 * الـAPI المستخدم: `GET /api/authors`
 * (`routes/global/author.js` → `getMyAuthors`)
 * يرجّع:
 *   { success, data: Author[], pagination: { page, limit, total, pages } }
 *   Author = { _id, owner, belongsToQU, nationalId, nameAr, nameEn, email,
 *              university, college, department, job, academicDegree }
 *
 * ✅ يعرض **أسماء** مرورًا، والمستخدم لا يكتب ObjectId أبدًا.
 *    قيمة الـform = `string[]` من الـ`_id`s — وهذا بالضبط ما
 *    يتوقعه البack في `internationalResearchEvaluation[i][researchAuthors][j]`
 *    فلا تغيير على الـpayload.
 *
 * ⚠️ البack (`validateAuthorsBelongTo`) قد يتأكد أن كل مؤلف تابع
 *    للمستخدم الحالي، والـ`/api/authors` يرجّع "مؤلفاتي" فقط.
 */
@Component({
  selector: 'app-author-multi-select',
  templateUrl: './author-multi-select.component.html',
  styleUrls: ['./author-multi-select.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AuthorMultiSelectComponent),
      multi: true,
    },
  ],
})
export class AuthorMultiSelectComponent
  implements ControlValueAccessor, OnDestroy
{
  @Input() placeholder = 'اختر المؤلفين';
  @Input() disabled = false;
  /** أقصى عدد مؤلفين في الصفحة الواحدة من الـAPI */
  @Input() pageSize = 50;

  /**
   * مؤلف ثابت (مقدّم الطلب) يظهر كأول chip للعرض فقط:
   * لا يدخل في قيمة الـcontrol ولا يمكن حذفه.
   */
  @Input() fixedAuthor: { _id?: string; nameAr?: string; nameEn?: string } | null = null;
  @Input() fixedAuthorLabel = 'المتقدم';

  /** القيمة = string[] من الـ_ids */
  value: string[] = [];

  /** المؤلفون المحمّلون */
  options: Author[] = [];

  /** أسماء المؤرخين المحفوظين خارج الصفحة الحالية (بحث/ترقيم) */
  private readonly authorCache = new Map<string, Author>();
  /** معرّفات جاري جلبها حتى لا نكرر الطلب */
  private readonly hydrating = new Set<string>();

  search = '';
  open = false;
  loading = false;
  errorMessage = '';
  /** للـkeyboard navigation */
  highlightedIndex = -1;

  private readonly search$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  private onChange: (value: string[]) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(
    private authorService: AuthorService,
    private cdr: ChangeDetectorRef,
    private host: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    // ✅ debounce — مانبعتش request لكل حرف
    this.search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((term) => {
          this.loading = true;
          this.errorMessage = '';
          this.cdr.markForCheck();
          return this.authorService
            .getAuthors({
              page: 1,
              limit: this.pageSize,
              ...(term ? { search: term } : {}),
            })
            .pipe(
              catchError(() => {
                this.errorMessage =
                  'تعذّر تحميل قائمة المؤلفين، حاول مرة أخرى.';
                return of(null);
              }),
              finalize(() => {
                this.loading = false;
                this.cdr.markForCheck();
              })
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res?.data) {
          this.options = res.data;
          this.cdr.markForCheck();
        }
      });

    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private load(term = ''): void {
    this.search$.next(term);
  }

  /* ------------------------- ControlValueAccessor ------------------------- */

  writeValue(value: unknown): void {
    const arr = Array.isArray(value) ? value : [];
    this.value = arr
      .map((v: any) => (typeof v === 'string' ? v : v?._id))
      .filter((v: any): v is string => typeof v === 'string' && !!v.trim());
    this.hydrateMissingAuthors();
    this.cdr.markForCheck();
  }

  /**
   * القيمة المحفوظة قد تكون خارج أول {pageSize} مؤلف (أو خارج نتائج البحث).
   * نجيب أسماءها مرة واحدة من الـAPI، ونحتفظ بها في cache مستقل عن الصفحة الحالية.
   */
  private hydrateMissingAuthors(): void {
    const missing = this.value.filter(
      (id) =>
        !this.options.some((option) => option._id === id) &&
        !this.authorCache.has(id) &&
        !this.hydrating.has(id)
    );

    if (missing.length === 0) return;

    for (const id of missing) this.hydrating.add(id);

    this.authorService
      .getAuthorsByIds(missing)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          for (const id of missing) this.hydrating.delete(id);
        })
      )
      .subscribe({
        next: (res) => {
          for (const author of res?.data || []) {
            if (author?._id) this.authorCache.set(author._id, author);
          }
          this.cdr.markForCheck();
        },
        // مؤلف محذوف/غير مسموح: يفضل fallback بدون كسر الشاشة
        error: () => {
          this.cdr.markForCheck();
        },
      });
  }

  private findAuthor(id: string): Author | undefined {
    return (
      this.options.find((option) => option._id === id) ||
      this.authorCache.get(id)
    );
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.cdr.markForCheck();
  }

  /* ------------------------------ Interaction ------------------------------ */

  toggleDropdown(): void {
    if (this.disabled) return;
    this.open = !this.open;
    if (this.open) this.load(this.search);
    else this.onTouched();
    this.cdr.markForCheck();
  }

  onSearchInput(term: string): void {
    this.search = term;
    this.load(term);
  }

  isSelected(authorId: string): boolean {
    return this.value.includes(authorId);
  }

  toggleOption(author: Author): void {
    if (this.disabled || !author?._id) return;
    const id = author._id;
    this.value = this.isSelected(id)
      ? this.value.filter((v) => v !== id)
      : [...this.value, id];
    this.onChange([...this.value]);
    this.onTouched();
    this.cdr.markForCheck();
  }

  removeChip(authorId: string, event?: Event): void {
    event?.stopPropagation();
    if (this.disabled) return;
    this.value = this.value.filter((v) => v !== authorId);
    this.onChange([...this.value]);
    this.onTouched();
    this.cdr.markForCheck();
  }

  clearAll(event?: Event): void {
    event?.stopPropagation();
    if (this.disabled || this.value.length === 0) return;
    this.value = [];
    this.onChange([]);
    this.onTouched();
    this.cdr.markForCheck();
  }

  /* -------------------------------- Helpers -------------------------------- */

  /** ✅ الاسم المعروض — اسم دائمًا، وليس id */
  label(author: Author): string {
    return authorLabel(author, this.options);
  }

  /** اسم مقدّم الطلب في الـchip الثابت */
  get fixedAuthorName(): string {
    if (!this.fixedAuthor) return '';
    return (
      this.fixedAuthor.nameAr ||
      this.fixedAuthor.nameEn ||
      ''
    ).trim();
  }

  /** ✅ سطر فرعي للتمييز */
  meta(author: Author): string {
    return [author.academicDegree, author.department, author.email]
      .filter(Boolean)
      .join(' · ');
  }

  /**
   * ✅ اسم المؤلف المحدد.
   * إذا لم يكن موجودًا في الصفحة الحالية (بحث/صفحة أخرى) نعرض
   * "مؤلف غير متوفر" بدل الـid — **لا حالة تُطبع فيها ObjectId أبدًا**.
   */
  labelForValue(id: string): string {
    const found = this.findAuthor(id);
    return found ? this.label(found) : UNKNOWN_AUTHOR_LABEL;
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open) {
      event.preventDefault();
      this.open = false;
      this.cdr.markForCheck();
      return;
    }

    if (!this.open) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.toggleDropdown();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.highlightedIndex = Math.min(
        this.highlightedIndex + 1,
        this.options.length - 1
      );
      this.cdr.markForCheck();
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.highlightedIndex = Math.max(this.highlightedIndex - 1, 0);
      this.cdr.markForCheck();
      return;
    }

    if (event.key === 'Enter' && this.highlightedIndex >= 0) {
      event.preventDefault();
      const author = this.options[this.highlightedIndex];
      if (author) this.toggleOption(author);
    }
  }

  /** ✅ الإغلاق بالضغط خارجه */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open) return;
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.open = false;
    this.onTouched();
    this.cdr.markForCheck();
  }
}