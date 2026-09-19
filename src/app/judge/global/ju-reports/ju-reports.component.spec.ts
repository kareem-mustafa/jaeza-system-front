import { ComponentFixture, TestBed } from '@angular/core/testing';

import { JuReportsComponent } from './ju-reports.component';

describe('JuReportsComponent', () => {
  let component: JuReportsComponent;
  let fixture: ComponentFixture<JuReportsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [JuReportsComponent]
    });
    fixture = TestBed.createComponent(JuReportsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
