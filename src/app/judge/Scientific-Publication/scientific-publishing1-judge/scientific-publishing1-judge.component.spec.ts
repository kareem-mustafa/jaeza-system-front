import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScientificPublishing1JudgeComponent } from './scientific-publishing1-judge.component';

describe('ScientificPublishing1JudgeComponent', () => {
  let component: ScientificPublishing1JudgeComponent;
  let fixture: ComponentFixture<ScientificPublishing1JudgeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ScientificPublishing1JudgeComponent]
    });
    fixture = TestBed.createComponent(ScientificPublishing1JudgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
