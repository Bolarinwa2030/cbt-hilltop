import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { resetDb } from '@/mocks/db'
import { server } from '@/mocks/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetDb()
  sessionStorage.clear()
  localStorage.clear()
})
afterAll(() => server.close())

// jsdom gaps that Radix dialogs touch
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
Element.prototype.scrollIntoView ??= () => {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.setPointerCapture ??= () => {}

// jsdom's File and FormData aren't understood by Node's fetch (the file would arrive as the text "[object File]").
// Use Node's own so multipart uploads behave as they do in a real browser.
import { File as NodeFile } from 'node:buffer'
const NodeFormData = (await new Response(new URLSearchParams()).formData()).constructor as typeof FormData
globalThis.File = NodeFile as unknown as typeof File
globalThis.FormData = NodeFormData
