import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectAwardComponent } from './select-award.component';

describe('SelectAwardComponent', () => {
  let component: SelectAwardComponent;
  let fixture: ComponentFixture<SelectAwardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SelectAwardComponent]
    });
    fixture = TestBed.createComponent(SelectAwardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
