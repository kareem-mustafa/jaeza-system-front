import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationDetails3Component } from './application-details-3.component';

describe('ApplicationDetails3Component', () => {
  let component: ApplicationDetails3Component;
  let fixture: ComponentFixture<ApplicationDetails3Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationDetails3Component]
    });
    fixture = TestBed.createComponent(ApplicationDetails3Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
