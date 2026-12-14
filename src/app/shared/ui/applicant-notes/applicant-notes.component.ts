import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ApplicationNoteItem } from '../../../core/models/exceptions';
import { ApplicantNotesStore } from './applicant-notes.store';

/**
 * ملاحظات الإدارة على طلب المتقدم.
 * تعرض الأحدث أولًا، وتعيد التحميل دوريًا حتى تظهر الملاحظة بعد إرسالها.
 */
@Component({
  selector: 'app-applicant-notes',
  templateUrl: './applicant-notes.component.html',
  styleUrls: ['./applicant-notes.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicantNotesComponent implements OnInit, OnChanges, OnDestroy {
  @Input() applicationId: string | null | undefined;
  /** 'general' = ملاحظات المحكّم العامة غير المرتبطة بطلب (شريط فوق شبكة الطلبات). */
  @Input() mode: 'application' | 'general' = 'application';

  notes: ApplicationNoteItem[] = [];
  expanded = false;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly store: ApplicantNotesStore,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.store.acquire();
    this.store.notes$.pipe(takeUntil(this.destroy$)).subscribe(() => this.sync());

    this.store.ensureFresh();
    this.sync();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['applicationId']) {
      this.expanded = false;
      this.sync();
    }
  }

  ngOnDestroy(): void {
    this.store.release();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** عدد الملاحظات المعروضة قبل التوسيع — الكل ظاهر بوضوح من غير إخفاء. */
  private static readonly COLLAPSED_COUNT = 3;

  get visibleNotes(): ApplicationNoteItem[] {
    return this.expanded
      ? this.notes
      : this.notes.slice(0, ApplicantNotesComponent.COLLAPSED_COUNT);
  }

  get hasMore(): boolean {
    return this.notes.length > ApplicantNotesComponent.COLLAPSED_COUNT;
  }

  toggleExpanded(): void {
    this.expanded = !this.expanded;
  }

  /** عنوان الملاحظة حسب جمهورها: ملاحظات المحكّم لا تُسمّى «ملاحظة الإدارة» مجردة. */
  noteLabel(note: ApplicationNoteItem): string {
    return note.visibility === 'judge'
      ? 'ملاحظة الإدارة للمحكّم'
      : 'ملاحظة الإدارة';
  }

  noteAuthor(note: ApplicationNoteItem): string {
    const creator: any = note.createdBy;
    return creator?.fullName || creator?.email || '';
  }

  private sync(): void {
    this.notes =
      this.mode === 'general'
        ? this.store.generalJudgeNotes()
        : this.store.notesFor(this.applicationId);
    // الصفحات الأب OnPush: من غير التعليم ده النوتس مش بتترسم غير بعد أي تفاعل (كليك).
    this.cdr.markForCheck();
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  trackById(_index: number, note: ApplicationNoteItem): string {
    return note._id;
  }
}
