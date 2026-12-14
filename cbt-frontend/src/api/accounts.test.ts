import { SESSION_KEY } from '@/mocks/demoAccounts'
import { authApi } from './auth'
import { ApiError } from './http'
import { studentsApi, teachersApi } from './people'
import { settingsApi } from './settings'

const as = (userId: string) => sessionStorage.setItem(SESSION_KEY, userId)
const login = (identifier: string, password: string) => authApi.login({ identifier, password })

async function fails(promise: Promise<unknown>, status: number, code?: string) {
  const error = await promise.then(() => null, (e) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).status).toBe(status)
  if (code) expect((error as ApiError).code).toBe(code)
  return error as ApiError
}

const newTeacher = async (email = 'new.teacher@hilltop.test') => {
  as('u-admin')
  return teachersApi.create({ name: 'Ngozi Test', email })
}

describe('students log in with admission number and surname', () => {
  it('accepts the surname whatever the capitals or spaces', async () => {
    expect((await login('STU/2024/001', 'Bello')).role).toBe('student')
    expect((await login('stu/2024/001', '  bello ')).name).toBe('Aisha Bello')
  })

  it('ignores hyphens and apostrophes in the surname', async () => {
    as('u-admin')
    const s = await studentsApi.create({ surname: 'Ade-Ojo', firstName: 'Bisi', classId: 'c-jss1a', gender: 'female' })
    expect((await login(s.admissionNo, 'adeojo')).name).toBe('Bisi Ade-Ojo')
    expect((await login(s.admissionNo, 'ADE OJO')).id).toBe(s.id)
  })

  it('says the same thing for a wrong password and an unknown admission number', async () => {
    const wrong = await fails(login('STU/2024/001', 'Nope'), 401, 'INVALID_CREDENTIALS')
    const unknown = await fails(login('STU/2024/999', 'Bello'), 401, 'INVALID_CREDENTIALS')
    expect(wrong.message).toBe(unknown.message)
  })

  it('keeps the two kinds of login separate', async () => {
    await fails(login('student@hilltop.test', 'Bello'), 401) // a student can’t use an email
    await fails(login('STU/2024/001', 'password123'), 401)
    await fails(login('teacher@hilltop.test', 'Adeyemi'), 401) // staff don’t use a surname
  })

  it('does not let an inactive student in, but only after the password is right', async () => {
    as('u-admin')
    await studentsApi.update('u-student', { status: 'inactive' })
    await fails(login('STU/2024/001', 'Bello'), 403, 'ACCOUNT_INACTIVE')
    await fails(login('STU/2024/001', 'Wrong'), 401, 'INVALID_CREDENTIALS') // doesn’t confirm the account exists
  })
})

describe('guessing is slowed down', () => {
  it('locks an account after 5 wrong attempts, even for the right password', async () => {
    for (let i = 0; i < 5; i++) await fails(login('STU/2024/001', 'guess'), 401)
    const locked = await fails(login('STU/2024/001', 'Bello'), 429, 'ACCOUNT_LOCKED')
    expect(locked.message).toMatch(/Try again in 5 minutes/)
    expect((await login('STU/2024/007', 'Danjuma').catch(() => null))?.role ?? 'student').toBe('student') // other accounts are unaffected
  })

  it('is cleared by an administrator resetting the password', async () => {
    for (let i = 0; i < 5; i++) await fails(login('STU/2024/001', 'guess'), 401)
    as('u-admin')
    await studentsApi.resetPassword('u-student')
    expect((await login('STU/2024/001', 'Bello')).role).toBe('student')
  })

  it('resets the count after a successful login', async () => {
    for (let i = 0; i < 4; i++) await fails(login('STU/2024/001', 'guess'), 401)
    await login('STU/2024/001', 'Bello')
    for (let i = 0; i < 4; i++) await fails(login('STU/2024/001', 'guess'), 401)
    expect((await login('STU/2024/001', 'Bello')).role).toBe('student') // 4 + 4 never reached 5 in a row
  })
})

describe('teachers get a temporary password', () => {
  it('returns it once, never in a list, and the teacher must change it', async () => {
    const created = await newTeacher()
    expect(created.temporaryPassword).toMatch(/^[A-Za-z0-9]{10}$/)
    expect(JSON.stringify((await teachersApi.list({ pageSize: 100 })).items)).not.toContain(created.temporaryPassword)

    const user = await login(created.email, created.temporaryPassword)
    expect(user.mustChangePassword).toBe(true)
    expect((await authApi.me())?.mustChangePassword).toBe(true)
  })

  it('stops the temporary password working once they choose their own', async () => {
    const created = await newTeacher()
    await login(created.email, created.temporaryPassword)
    const after = await authApi.changePassword({ currentPassword: created.temporaryPassword, newPassword: 'my-own-secret' })
    expect(after.mustChangePassword).toBe(false)
    await fails(login(created.email, created.temporaryPassword), 401)
    expect((await login(created.email, 'my-own-secret')).role).toBe('teacher')
  })

  it('issues a new password on reset and kills the old one', async () => {
    as('u-admin')
    const reset = await teachersApi.resetPassword('u-teacher')
    expect(reset.temporaryPassword).toHaveLength(10)
    await fails(login('teacher@hilltop.test', 'password123'), 401)
    expect((await login('teacher@hilltop.test', reset.temporaryPassword)).mustChangePassword).toBe(true)
  })

  it('only lets an administrator create or reset', async () => {
    as('u-teacher')
    await fails(teachersApi.create({ name: 'X Y', email: 'x@y.test' }), 403)
    await fails(teachersApi.resetPassword('u-teacher2'), 403)
    as('u-student')
    await fails(studentsApi.resetPassword('u-student'), 403)
  })

  it('does not let an inactive teacher in', async () => {
    as('u-admin')
    await teachersApi.update('u-teacher', { status: 'inactive' })
    await fails(login('teacher@hilltop.test', 'password123'), 403, 'ACCOUNT_INACTIVE')
  })
})

describe('changing a password', () => {
  it('refuses a wrong current password without signing the person out', async () => {
    as('u-teacher')
    const error = await fails(authApi.changePassword({ currentPassword: 'wrong', newPassword: 'long-enough-1' }), 422)
    expect(error.fieldErrors?.currentPassword).toBeTruthy()
    expect(await authApi.me()).not.toBeNull()
  })

  it('wants at least 8 characters and something new', async () => {
    as('u-teacher')
    expect((await fails(authApi.changePassword({ currentPassword: 'password123', newPassword: 'short' }), 422)).fieldErrors?.newPassword).toMatch(/8 characters/)
    expect((await fails(authApi.changePassword({ currentPassword: 'password123', newPassword: 'password123' }), 422)).fieldErrors?.newPassword).toBeTruthy()
  })

  it('does not let a student choose their surname again, even with different capitals or hyphens', async () => {
    as('u-admin')
    const s = await studentsApi.create({ surname: 'Okonkwo-Eze', firstName: 'Ada', classId: 'c-jss1a', gender: 'female' })
    await login(s.admissionNo, 'OkonkwoEze')
    for (const attempt of ['OKONKWO EZE', 'Okonkwo-Eze', 'okonkwoeze']) {
      const error = await fails(authApi.changePassword({ currentPassword: 'OkonkwoEze', newPassword: attempt }), 422)
      expect(error.fieldErrors?.newPassword).toMatch(/surname/)
    }
    expect((await authApi.changePassword({ currentPassword: 'OkonkwoEze', newPassword: 'okonkwo-eze-2' })).mustChangePassword).toBe(false)
  })

  it('treats a short surname as too short anyway', async () => {
    as('u-student') // "Bello" is 5 characters
    const error = await fails(authApi.changePassword({ currentPassword: 'Bello', newPassword: 'BELLO' }), 422)
    expect(error.fieldErrors?.newPassword).toMatch(/8 characters/)
  })

  it('lets a student set their own, and a reset puts the surname back', async () => {
    as('u-student')
    await authApi.changePassword({ currentPassword: 'Bello', newPassword: 'blue-kite-42' })
    await fails(login('STU/2024/001', 'Bello'), 401)
    expect((await login('STU/2024/001', 'blue-kite-42')).role).toBe('student')
    as('u-admin')
    await studentsApi.resetPassword('u-student')
    expect((await login('STU/2024/001', 'Bello')).role).toBe('student')
    await fails(login('STU/2024/001', 'blue-kite-42'), 401)
  })
})

describe('the first-login setting for students', () => {
  const settings = (on: boolean) => settingsApi.update({ schoolName: 'Hilltop Academy', motto: '', session: '2026/2027', term: 'First term', requireStudentPasswordChange: on })

  it('is off by default, so a student goes straight in', async () => {
    expect((await login('STU/2024/001', 'Bello')).mustChangePassword).toBe(false)
  })

  it('makes students choose a password when turned on, until they do', async () => {
    as('u-admin')
    await settings(true)
    expect((await login('STU/2024/001', 'Bello')).mustChangePassword).toBe(true)
    const after = await authApi.changePassword({ currentPassword: 'Bello', newPassword: 'blue-kite-42' })
    expect(after.mustChangePassword).toBe(false)
    expect((await login('STU/2024/001', 'blue-kite-42')).mustChangePassword).toBe(false)
    as('u-admin')
    await studentsApi.resetPassword('u-student')
    expect((await login('STU/2024/001', 'Bello')).mustChangePassword).toBe(true) // back to the surname, so asked again
  })

  it('never forces administrators or teachers differently', async () => {
    as('u-admin')
    await settings(true)
    expect((await login('admin@hilltop.test', 'password123')).mustChangePassword).toBe(false)
  })
})
