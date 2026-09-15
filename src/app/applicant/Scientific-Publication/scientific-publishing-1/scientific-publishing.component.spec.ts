import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScientificPublishingComponent } from './scientific-publishing.component';

describe('ScientificPublishingComponent', () => {
  let component: ScientificPublishingComponent;
  let fixture: ComponentFixture<ScientificPublishingComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ScientificPublishingComponent]
    });
    fixture = TestBed.createComponent(ScientificPublishingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
