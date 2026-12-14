export type Role = 'admin' | 'teacher' | 'student'

export interface User {
  id: string
  name: string
  /** Staff log in with this. Optional for students, who log in with their admission number. */
  email: string
  role: Role
  admissionNo?: string
  /** True until the person chooses their own password. The app sends them to the change-password screen first. */
  mustChangePassword?: boolean
}
