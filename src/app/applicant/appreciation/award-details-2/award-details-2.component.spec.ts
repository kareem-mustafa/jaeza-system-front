import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AwardDetails2Component } from './award-details-2.component';

describe('AwardDetails2Component', () => {
  let component: AwardDetails2Component;
  let fixture: ComponentFixture<AwardDetails2Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AwardDetails2Component]
    });
    fixture = TestBed.createComponent(AwardDetails2Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
