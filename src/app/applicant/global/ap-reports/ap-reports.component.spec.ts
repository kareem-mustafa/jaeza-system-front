import { ComponentFixture, TestBed } from '@angular/core/testing';

import { APReportsComponent } from './ap-reports.component';

describe('APReportsComponent', () => {
  let component: APReportsComponent;
  let fixture: ComponentFixture<APReportsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [APReportsComponent]
    });
    fixture = TestBed.createComponent(APReportsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
