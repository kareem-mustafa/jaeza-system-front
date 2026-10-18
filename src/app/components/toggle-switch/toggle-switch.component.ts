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
 * الغرض: حقول الـboolean في الباك (زي `active`) كانت بتظهر كـ
 * `checkbox` عادي، وده:
 *   - مش بيوضح الحالة الحالية بصرياً (مفعّل / غير مفعّل)
 *   - صعب على الموبايل
 *   - ومفيشAccessible name كويس
 *
 * المكوّن ده `ControlValueAccessor` كامل، فبيشتغل مع
 * `formControlName` على طول ويبعث **boolean** فعلي (`true`/`false`)
 * — مافيش أي نص عربي بيتبعت للباك.
 *
 * ⚠️ عام ومش متخصص في نموذج التفوق — أي فورم تاني
 *    بيحتاج boolean toggle يقدر يستخدمه.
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
  /** النص لما تكون `true` */
  @Input() onLabel = 'مفعّل';
  /** النص لما تكون `false` */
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
    // ⚠️ `!!null` = false و`!!'false'` = true — عشان كده بنحصر
    //    القيمة في boolean واحد، زي ما الباك متوقع.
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

  /** ✅ Enter / Space يشتغلوا زي الـcheckbox العادي (أزرار حقيقية) */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.toggle();
  }

  get stateLabel(): string {
    return this.value ? this.onLabel : this.offLabel;
  }
}