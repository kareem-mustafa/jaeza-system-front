import { Pipe, PipeTransform } from '@angular/core';

import { authorSubtitle } from '../../core/utils/author-display';

/**
 * سطر المؤلف الموحّد:
 *   الاسم — الدرجة العلمية — الكلية — القسم — الجامعة
 *
 * - يتجاهل القيم الفارغة.
 * - يزيل التكرار.
 * - لا يُظهر `[object Object]` أو ObjectId أبدًا.
 */
@Pipe({
  name: 'authorSubtitle',
  pure: true,
})
export class AuthorSubtitlePipe implements PipeTransform {
  transform(author: unknown): string {
    return authorSubtitle(author);
  }
}
