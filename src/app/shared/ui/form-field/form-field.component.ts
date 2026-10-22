import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-form-field',
  templateUrl: './form-field.component.html',
  styleUrls: ['./form-field.component.css'],
})
export class FormFieldComponent {
  @Input() label = '';
  @Input() forId = '';
  @Input() hint = '';
  @Input() error = '';
  @Input() required = false;
  @Input() hideLabel = false;
  @Input() inline = false;

  get hintId(): string {
    return this.forId ? `${this.forId}-hint` : '';
  }

  get errorId(): string {
    return this.forId ? `${this.forId}-error` : '';
  }
}
