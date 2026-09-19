import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SVReportsComponent } from './sv-reports.component';

describe('SVReportsComponent', () => {
  let component: SVReportsComponent;
  let fixture: ComponentFixture<SVReportsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SVReportsComponent]
    });
    fixture = TestBed.createComponent(SVReportsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
