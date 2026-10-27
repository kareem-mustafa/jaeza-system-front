import {
  ChangeDetectionStrategy,
  Component,
  Input,
  forwardRef,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * ✅ Toggle switch عام (Reusable)
 * ------------------------------------------------------------
 * الغرض: حقول الـboolean في الباك (مثل `active`) كانت تظهر كـ
 * `checkbox` عادي، وهذا:
 *   - لا يوضح الحالة الحالية بصريًا (مفعّل / غير مفعّل)
 *   - صعب على الموبايل
 *   - ولا يوفر Accessible name جيدًا
 *
 * هذا المكوّن `ControlValueAccessor` كامل، فيعمل مع
 * `formControlName` مباشرة ويرسل **boolean** فعليًا (`true`/`false`)
 * — لا يُرسل أي نص عربي إلى الباك.
 *
 * ⚠️ عام وليس متخصصًا في نموذج التفوق — أي فورم آخر
 *    يحتاج boolean toggle يمكنه استخدامه.
 */
@Component({
  selector: 'app-toggle-switch',
  templateUrl: './toggle-switch.component.html',
  styleUrls: ['./toggle-switch.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ToggleSwitchComponent),
      multi: true,
    },
  ],
})
export class ToggleSwitchComponent implements ControlValueAccessor {
  /** النص عند `true` */
  @Input() onLabel = 'مفعّل';
  /** النص عند `false` */
  @Input() offLabel = 'غير مفعّل';
  /** اسم مقروء لقارئات الشاشة */
  @Input() ariaLabel = 'تفعيل';
  /** تعطيل التفاعل (عرض فقط) */
  @Input() disabled = false;

  value = false;

  private onChange: (value: boolean) => void = () => {};
  private onTouched: () => void = () => {};

  /* ------------------------- ControlValueAccessor ------------------------- */

  writeValue(value: boolean | null | undefined): void {
    // ⚠️ `!!null` = false و`!!'false'` = true — لذلك نحصر
    //    القيمة في boolean واحد، كما يتوقع الباك.
    this.value = value === true || (value as unknown) === 'true';
  }

  registerOnChange(fn: (value: boolean) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  /* ------------------------------- Interaction ------------------------------ */

  toggle(): void {
    if (this.disabled) return;
    this.value = !this.value;
    this.onChange(this.value);
    this.onTouched();
  }

  /** ✅ Enter / Space يعملان مثل الـcheckbox العادي (أزرار حقيقية) */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.toggle();
  }

  get stateLabel(): string {
    return this.value ? this.onLabel : this.offLabel;
  }
}