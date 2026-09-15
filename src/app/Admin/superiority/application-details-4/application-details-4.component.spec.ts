import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationDetails4Component } from './application-details-4.component';

describe('ApplicationDetails4Component', () => {
  let component: ApplicationDetails4Component;
  let fixture: ComponentFixture<ApplicationDetails4Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationDetails4Component]
    });
    fixture = TestBed.createComponent(ApplicationDetails4Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
