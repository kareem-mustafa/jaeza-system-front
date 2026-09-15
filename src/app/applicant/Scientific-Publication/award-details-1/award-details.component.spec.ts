import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardDetailsComponent } from './award-details.component';

describe('AwardDetailsComponent', () => {
  let component: AwardDetailsComponent;
  let fixture: ComponentFixture<AwardDetailsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardDetailsComponent]
    });
    fixture = TestBed.createComponent(AwardDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
