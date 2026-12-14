import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { RouteErrorPage } from './RouteErrorPage'

function Boom(): never {
  throw new Error('chunk failed to load')
}

describe('RouteErrorPage', () => {
  it('replaces a crashed page with a calm message, reassures students mid-exam, and offers a way back', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createMemoryRouter([{ path: '/', element: <Boom />, errorElement: <RouteErrorPage /> }])
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('your answers are safe and your time is still counting')
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to my dashboard' })).toHaveAttribute('href', '/')
    expect(screen.queryByText('chunk failed to load')).not.toBeInTheDocument() // the technical message stays out of sight
    expect(log).toHaveBeenCalled() // but it is logged for whoever is debugging
    log.mockRestore()
  })
})
