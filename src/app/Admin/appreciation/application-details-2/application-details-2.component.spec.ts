import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationDetails2Component } from './application-details-2.component';

describe('ApplicationDetails2Component', () => {
  let component: ApplicationDetails2Component;
  let fixture: ComponentFixture<ApplicationDetails2Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationDetails2Component]
    });
    fixture = TestBed.createComponent(ApplicationDetails2Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
