import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SessionListCache } from '../utils/session-list-cache';

import { environment } from '../../environments/environment';
import {
  College,
  CollegeResponse,
  CollegesResponse,
  CollegeTreeResponse,
  Department,
  DepartmentResponse,
  DepartmentsResponse,
  DeleteCollegeDepartmentResponse,
  University,
  UniversitiesResponse,
  UniversityResponse,
  UniversityTreeResponse,
} from '../models/college-department';

/**
 * ✅ CollegeDepartmentService
 * مطابق تماماً لـ:
 *   - controller/global/collegeDepartment.js
 *   - routes/global/collegeDepartment.js   (/api/universities + /api/colleges + /api/departments)
 *
 * الصلاحيات (من الباك):
 *  - الكتابة (POST/PUT/DELETE): admin | supervisor
 *  - القراءة (GET):            أي مستخدم مسجّل
 *  - استثناء: `GET /colleges/with-departments` عامة (مطلوبة في التسجيل قبل الدخول)
 */
@Injectable({ providedIn: 'root' })
export class CollegeDepartmentService {

  private readonly universitiesUrl = `${environment.apiUrl}/universities`;
  private readonly collegesUrl = `${environment.apiUrl}/colleges`;
  private readonly departmentsUrl = `${environment.apiUrl}/departments`;

  /** قوائم الجامعات/الكليات/الأقسام مكاشفة — تُبطل عند أي كتابة في أيٍّ منها. */
  private readonly listCache = new SessionListCache();

  constructor(private http: HttpClient) {}

  /* ----------------------------- Universities ----------------------------- */

  /**
   * GET /universities
   * Response: { success, data: University[] }
   */
  getUniversities(): Observable<UniversitiesResponse> {
    return this.listCache.get('universities', () =>
      this.http.get<UniversitiesResponse>(this.universitiesUrl),
    );
  }

  /**
   * GET /universities/tree
   * Response: { success, data: UniversityWithColleges[] }  (جامعة → كليات → أقسام)
   */
  getUniversityTree(): Observable<UniversityTreeResponse> {
    return this.listCache.get('universities:tree', () =>
      this.http.get<UniversityTreeResponse>(`${this.universitiesUrl}/tree`),
    );
  }

  /**
   * POST /universities     (admin | supervisor)
   * Body:     { title }
   * Response: { success, message, data: University }
   */
  addUniversity(title: string): Observable<UniversityResponse> {
    return this.http
      .post<UniversityResponse>(this.universitiesUrl, { title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * PUT /universities/:id   (admin | supervisor)
   * Body:     { title }
   */
  updateUniversity(id: string, title: string): Observable<UniversityResponse> {
    return this.http
      .put<UniversityResponse>(`${this.universitiesUrl}/${id}`, { title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * DELETE /universities/:id  (409 إذا كان للجامعة كليات أو مستخدمون)
   */
  deleteUniversity(id: string): Observable<DeleteCollegeDepartmentResponse> {
    return this.http
      .delete<DeleteCollegeDepartmentResponse>(`${this.universitiesUrl}/${id}`)
      .pipe(this.listCache.tapInvalidate());
  }

  /* ------------------------------ Colleges ------------------------------ */

  /**
   * POST /colleges
   * Body:     { university, title }
   * Response: { success, message, data: College }
   */
  addCollege(university: string, title: string): Observable<CollegeResponse> {
    return this.http
      .post<CollegeResponse>(this.collegesUrl, { university, title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * PUT /colleges/:id
   * Body:     { university, title }
   * Response: { success, message, data: College }
   */
  updateCollege(id: string, university: string, title: string): Observable<CollegeResponse> {
    return this.http
      .put<CollegeResponse>(`${this.collegesUrl}/${id}`, { university, title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * DELETE /colleges/:id
   * Response: { success, message }
   */
  deleteCollege(id: string): Observable<DeleteCollegeDepartmentResponse> {
    return this.http
      .delete<DeleteCollegeDepartmentResponse>(`${this.collegesUrl}/${id}`)
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * GET /colleges
   * Response: { success, data: College[] }
   */
  getColleges(): Observable<CollegesResponse> {
    return this.listCache.get('colleges', () =>
      this.http.get<CollegesResponse>(this.collegesUrl),
    );
  }

  /**
   * GET /colleges/:id
   * Response: { success, data: College }
   */
  getCollegeById(id: string): Observable<CollegeResponse> {
    return this.http.get<CollegeResponse>(`${this.collegesUrl}/${id}`);
  }

  /**
   * GET /colleges/with-departments
   * Response: { success, data: CollegeWithDepartments[] }
   * Auth:     عام (بيشتغل في صفحة التسجيل قبل تسجيل الدخول)
   *
   * ⭐ هذا الـendpoint الذي تحتاجه الـdropdowns (كلية → قسم).
   */
  getCollegeDepartmentTree(): Observable<CollegeTreeResponse> {
    return this.listCache.get('colleges:with-departments', () =>
      this.http.get<CollegeTreeResponse>(`${this.collegesUrl}/with-departments`),
    );
  }

  /**
   * GET /colleges/:collegeId/departments
   * Response: { success, data: Department[] }  (يمتد الباك college هنا)
   */
  getDepartmentsByCollege(collegeId: string): Observable<DepartmentsResponse> {
    return this.listCache.get(`departments:college:${collegeId}`, () =>
      this.http.get<DepartmentsResponse>(`${this.collegesUrl}/${collegeId}/departments`),
    );
  }

  /* ----------------------------- Departments ---------------------------- */

  /**
   * POST /departments
   * Body:     { college, title }
   * Response: { success, message, data: Department }  (college = { _id, title })
   */
  addDepartment(college: string, title: string): Observable<DepartmentResponse> {
    return this.http
      .post<DepartmentResponse>(this.departmentsUrl, { college, title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * PUT /departments/:id
   * Body:     { college, title }
   * Response: { success, message, data: Department }
   */
  updateDepartment(
    id: string,
    college: string,
    title: string
  ): Observable<DepartmentResponse> {
    return this.http
      .put<DepartmentResponse>(`${this.departmentsUrl}/${id}`, { college, title })
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * DELETE /departments/:id
   * Response: { success, message }   (409 إذا كان القسم في استعمال مستمر)
   */
  deleteDepartment(id: string): Observable<DeleteCollegeDepartmentResponse> {
    return this.http
      .delete<DeleteCollegeDepartmentResponse>(`${this.departmentsUrl}/${id}`)
      .pipe(this.listCache.tapInvalidate());
  }

  /**
   * GET /departments?collegeId=...
   * Response: { success, data: Department[] }  (college معبّأ { _id, title })
   */
  getDepartments(collegeId?: string): Observable<DepartmentsResponse> {
    return this.listCache.get(`departments:${collegeId || 'all'}`, () =>
      this.http.get<DepartmentsResponse>(this.departmentsUrl, {
        params: collegeId ? { collegeId } : {},
      }),
    );
  }

  /**
   * GET /departments/:id
   * Response: { success, data: Department }
   */
  getDepartmentById(id: string): Observable<DepartmentResponse> {
    return this.http.get<DepartmentResponse>(`${this.departmentsUrl}/${id}`);
  }
}
