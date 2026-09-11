import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectPrizeComponent } from './select-prize.component';

describe('SelectPrizeComponent', () => {
  let component: SelectPrizeComponent;
  let fixture: ComponentFixture<SelectPrizeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SelectPrizeComponent]
    });
    fixture = TestBed.createComponent(SelectPrizeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
