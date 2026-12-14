import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { SelectAwardComponent } from './select-award.component';
import { SearchableSelectComponent } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcStatCardsComponent } from '../../exceptions/shared/exc-stat-cards.component';

describe('SelectAwardComponent', () => {
  let component: SelectAwardComponent;
  let fixture: ComponentFixture<SelectAwardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SelectAwardComponent, SearchableSelectComponent, ExcStatCardsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    fixture = TestBed.createComponent(SelectAwardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
