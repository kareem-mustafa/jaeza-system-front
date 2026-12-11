import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { SelectPrizeComponent } from './select-prize.component';

describe('SelectPrizeComponent', () => {
  let component: SelectPrizeComponent;
  let fixture: ComponentFixture<SelectPrizeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SelectPrizeComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(SelectPrizeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
