import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationsManagement2Component } from './applications-management-2.component';

describe('ApplicationsManagement2Component', () => {
  let component: ApplicationsManagement2Component;
  let fixture: ComponentFixture<ApplicationsManagement2Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagement2Component]
    });
    fixture = TestBed.createComponent(ApplicationsManagement2Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
