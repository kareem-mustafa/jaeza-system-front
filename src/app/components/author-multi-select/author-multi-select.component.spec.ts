import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AuthorMultiSelectComponent } from './author-multi-select.component';
import { AuthorService } from '../../core/services/author.service';
import { UNKNOWN_AUTHOR_LABEL } from '../../core/utils/author-display';

describe('AuthorMultiSelectComponent - hydration and fixed applicant chip', () => {
  let fixture: ComponentFixture<AuthorMultiSelectComponent>;
  let component: AuthorMultiSelectComponent;
  let getAuthorsSpy: jasmine.Spy;
  let getAuthorsByIdsSpy: jasmine.Spy;

  const APPLICANT_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const OTHER_ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';

  beforeEach(async () => {
    getAuthorsSpy = jasmine
      .createSpy('getAuthors')
      .and.returnValue(of({ success: true, data: [], pagination: { page: 1, limit: 50, total: 0, pages: 1 } }));
    getAuthorsByIdsSpy = jasmine
      .createSpy('getAuthorsByIds')
      .and.returnValue(of({ success: true, data: [] }));

    await TestBed.configureTestingModule({
      declarations: [AuthorMultiSelectComponent],
      providers: [
        {
          provide: AuthorService,
          useValue: { getAuthors: getAuthorsSpy, getAuthorsByIds: getAuthorsByIdsSpy },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthorMultiSelectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('hydrates a saved author id that is not in the current page and shows its name', () => {
    getAuthorsByIdsSpy.and.returnValue(
      of({ success: true, data: [{ _id: OTHER_ID, nameAr: 'Alpha Author', nameEn: '' }] }),
    );

    component.writeValue([OTHER_ID]);
    fixture.detectChanges();

    expect(getAuthorsByIdsSpy).toHaveBeenCalledWith([OTHER_ID]);
    expect(component.labelForValue(OTHER_ID)).toBe('Alpha Author');

    const chip = fixture.nativeElement.querySelector('.ams-chip-text');
    expect(chip.textContent.trim()).toBe('Alpha Author');
  });

  it('keeps hydrated names when paging/search replaces the options list', () => {
    getAuthorsByIdsSpy.and.returnValue(
      of({ success: true, data: [{ _id: OTHER_ID, nameAr: 'Cached Author', nameEn: '' }] }),
    );

    component.writeValue([OTHER_ID]);
    component.options = [];
    fixture.detectChanges();

    expect(component.labelForValue(OTHER_ID)).toBe('Cached Author');
  });

  it('falls back to the unknown-author label when the author was deleted', () => {
    getAuthorsByIdsSpy.and.returnValue(of({ success: true, data: [] }));

    component.writeValue([OTHER_ID]);
    fixture.detectChanges();

    expect(component.labelForValue(OTHER_ID)).toBe(UNKNOWN_AUTHOR_LABEL);
    expect(component.labelForValue(OTHER_ID)).not.toContain(OTHER_ID);
  });

  it('does not break or leak the id when hydration fails', () => {
    getAuthorsByIdsSpy.and.returnValue(throwError(() => new Error('not allowed')));

    expect(() => component.writeValue([OTHER_ID])).not.toThrow();
    expect(component.labelForValue(OTHER_ID)).toBe(UNKNOWN_AUTHOR_LABEL);
  });

  it('shows the applicant as a read-only fixed chip with no remove action', () => {
    component.fixedAuthor = {
      _id: APPLICANT_ID,
      nameAr: 'Applicant Name',
      nameEn: 'Applicant Name',
    };
    component.writeValue([OTHER_ID]);
    fixture.detectChanges();

    const fixed = fixture.nativeElement.querySelector('.ams-chip-fixed') as HTMLElement;
    expect(fixed).toBeTruthy();
    expect(fixed.textContent).toContain('Applicant Name');
    expect(fixed.querySelector('.ams-chip-remove')).toBeNull();
    expect(component.value).not.toContain(APPLICANT_ID);

    const removeButtons = fixture.nativeElement.querySelectorAll('.ams-chip-fixed .ams-chip-remove');
    expect(removeButtons.length).toBe(0);
  });
});
