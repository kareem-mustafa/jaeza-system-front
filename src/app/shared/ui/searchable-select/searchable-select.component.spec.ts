import { ElementRef } from '@angular/core';

import {
  SearchableSelectComponent,
  arabicSearchIncludes,
  normalizeArabicSearch,
} from './searchable-select.component';

describe('normalizeArabicSearch', () => {
  it('تطبيع أ/إ/آ وى وة والتشكيل والحالة', () => {
    expect(normalizeArabicSearch('أحمدى')).toBe('احمدي');
    expect(normalizeArabicSearch('إسلام')).toBe('اسلام');
    expect(normalizeArabicSearch('مدرسة')).toBe('مدرسه');
    expect(normalizeArabicSearch('مُحَمَّد')).toBe('محمد');
    expect(normalizeArabicSearch('ABC')).toBe('abc');
  });

  it('مطابقة في أي موضع من النص', () => {
    expect(arabicSearchIncludes('جائزة التفوق العلمي', 'تفوق')).toBeTrue();
    expect(arabicSearchIncludes('كل الجوائز', 'جوايز')).toBeFalse();
  });
});

describe('SearchableSelectComponent selection', () => {
  function create(): SearchableSelectComponent {
    const host = new ElementRef(document.createElement('div'));
    const component = new SearchableSelectComponent(host);
    component.label = 'الجائزة';
    component.allLabel = 'كل الجوائز';
    component.options = [
      { value: 'a', label: 'جائزة أ' },
      { value: 'b', label: 'جائزة ب' },
      { value: 'c', label: 'جائزة ج' },
    ];
    component.ngOnChanges({ selected: {} as never });
    return component;
  }

  it('الحقل المقفول: فاضي = العنصر النائب بس، وواحد = قيمته، ومتعدد = N محدَّد', () => {
    const component = create();
    expect(component.displayText).toBe('');
    expect(component.inputValue).toBe('');
    component.selectedValues = ['a'];
    expect(component.displayText).toBe('جائزة أ');
    component.selectedValues = ['a', 'b', 'c'];
    expect(component.displayText).toBe('3 محدَّد');
  });

  it('التبديل متعدد ويُصدر القيم الجديدة', () => {
    const component = create();
    const emitted: string[][] = [];
    component.selectedChange.subscribe((v) => emitted.push(v));
    component.toggleOption(component.options[0]);
    component.toggleOption(component.options[1]);
    component.toggleOption(component.options[0]);
    expect(component.selectedValues).toEqual(['b']);
    expect(emitted[emitted.length - 1]).toEqual(['b']);
  });
});
