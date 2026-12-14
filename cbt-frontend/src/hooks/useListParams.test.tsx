import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { useListParams, useSearchBox } from './useListParams'

function Harness() {
  const { params, update } = useListParams()
  const [input, setInput] = useSearchBox(params.get('search') ?? '', update)
  return (
    <>
      <input aria-label="Search" value={input} onChange={(e) => setInput(e.target.value)} />
      <output aria-label="Address">{params.toString()}</output>
      <button onClick={() => update({ search: 'from-elsewhere', page: undefined })}>Change elsewhere</button>
      <button onClick={() => update({ status: 'draft' })}>Add filter</button>
    </>
  )
}
const open = (search = '') => render(<MemoryRouter initialEntries={[`/${search}`]}><Harness /></MemoryRouter>)

describe('list search box', () => {
  it('waits until typing stops, then puts the search in the address and goes back to page 1', async () => {
    open('?page=3&status=approved')
    await userEvent.type(screen.getByLabelText('Search'), 'abc')
    expect(screen.getByLabelText('Address')).toHaveTextContent('page=3') // not yet: still typing
    await waitFor(() => expect(screen.getByLabelText('Address')).toHaveTextContent('status=approved&search=abc'))
    expect(screen.getByLabelText('Address')).not.toHaveTextContent('page=')
  })

  it('shows what is in the address when the page opens', () => {
    open('?search=hello')
    expect(screen.getByLabelText('Search')).toHaveValue('hello')
  })

  it('follows the address when it changes some other way, and is not overwritten by stale text', async () => {
    open()
    await userEvent.type(screen.getByLabelText('Search'), 'old')
    await userEvent.click(screen.getByRole('button', { name: 'Change elsewhere' })) // before the typing has settled
    expect(screen.getByLabelText('Search')).toHaveValue('from-elsewhere')
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.getByLabelText('Address')).toHaveTextContent('search=from-elsewhere')
    expect(screen.getByLabelText('Search')).toHaveValue('from-elsewhere')
  })

  it('leaves other filters alone', async () => {
    open('?search=x')
    await userEvent.click(screen.getByRole('button', { name: 'Add filter' }))
    expect(screen.getByLabelText('Address')).toHaveTextContent('search=x&status=draft')
  })

  it('clears the search from the address when the box is emptied', async () => {
    open('?search=abc')
    await userEvent.clear(screen.getByLabelText('Search'))
    await waitFor(() => expect(screen.getByLabelText('Address')).toHaveTextContent(/^$/))
  })
})
