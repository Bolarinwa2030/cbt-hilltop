import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { DataTable } from '@/components/ui/DataTable'
import { renderScreen } from '@/test/utils'
import { AppShell } from './AppShell'

const shell = (
  <Routes>
    <Route path="/admin" element={<AppShell />}>
      <Route index element={<><h1>Dashboard page</h1><Link to="/admin/loads-slowly">Go to the slow page</Link></>} />
      <Route path="students" element={<h1>Students page</h1>} />
      <Route path="loads-slowly" element={<LoadsSlowly />} />
    </Route>
  </Routes>
)

function LoadsSlowly() {
  // The heading appears a moment after the page does, like a screen waiting on its data.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 150)
    return () => clearTimeout(id)
  }, [])
  return ready ? <h1>Slow page</h1> : <p>Loading…</p>
}

describe('AppShell', () => {
  it('leaves focus alone on first load, then moves it to the new page’s heading after navigating', async () => {
    renderScreen(shell, { path: '/admin' })
    await screen.findByRole('heading', { name: 'Dashboard page' })
    expect(document.activeElement).toBe(document.body)

    await userEvent.click(screen.getAllByRole('link', { name: 'Students' })[0]!)
    const heading = await screen.findByRole('heading', { name: 'Students page' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('waits for a heading that only appears once the page has loaded its data', async () => {
    renderScreen(shell, { path: '/admin' })
    await userEvent.click(await screen.findByRole('link', { name: 'Go to the slow page' }))
    const heading = await screen.findByRole('heading', { name: 'Slow page' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('has a skip link to the main content', async () => {
    renderScreen(shell, { path: '/admin' })
    const skip = await screen.findByRole('link', { name: 'Skip to content' })
    expect(skip).toHaveAttribute('href', '#main')
    expect(document.getElementById('main')).toBeInTheDocument()
  })

  it('shows the academic session and term, and how many exams are waiting for approval', async () => {
    renderScreen(shell, { path: '/admin' })
    expect(await screen.findByText(/2026\/2027 · First term/)).toBeInTheDocument()
    expect(await screen.findAllByLabelText('1 waiting')).not.toHaveLength(0)
  })

  it('opens the menu as a dialog, closes it with Escape, and returns focus to the button', async () => {
    renderScreen(shell, { path: '/admin' })
    const opener = await screen.findByRole('button', { name: 'Open menu' })
    await userEvent.click(opener)
    const dialog = await screen.findByRole('dialog', { name: 'Navigation menu' })
    expect(within(dialog).getByRole('button', { name: 'Close menu' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(opener).toHaveFocus()
  })

  it('closes the menu when a link in it is chosen, and the new page gets focus', async () => {
    renderScreen(shell, { path: '/admin' })
    await userEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
    const dialog = await screen.findByRole('dialog', { name: 'Navigation menu' })
    await userEvent.click(within(dialog).getByRole('link', { name: 'Students' }))
    const heading = await screen.findByRole('heading', { name: 'Students page' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('offers the account menu with change password and log out', async () => {
    renderScreen(shell, { path: '/admin' })
    await userEvent.click(await screen.findByRole('button', { name: /Amaka Okoye|AO/ }))
    expect(await screen.findByRole('link', { name: 'Change password' })).toHaveAttribute('href', '/account/password')
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('link', { name: 'Change password' })).not.toBeInTheDocument()
  })
})

describe('DataTable', () => {
  it('can be scrolled with the keyboard when it is wider than the screen, and keeps its actions column pinned', () => {
    renderScreen(
      <DataTable
        caption="People"
        rows={[{ id: '1', name: 'Ann' }]}
        getKey={(r) => r.id}
        empty={null}
        columns={[
          { header: 'Name', cell: (r) => r.name },
          { header: 'Actions', srOnlyHeader: true, cell: () => <button>Edit</button> },
        ]}
      />,
    )
    const region = screen.getByRole('region', { name: 'People table' })
    expect(region).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('button', { name: 'Edit' }).closest('td')).toHaveClass('sticky', 'right-0')
  })
})
