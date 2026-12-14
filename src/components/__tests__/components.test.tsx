import { render, screen } from '@testing-library/react'
import { Inbox } from 'lucide-react'
import { EmptyState } from '../EmptyState'
import { Markdown } from '../Markdown'
import { ResponsiveTable } from '../ResponsiveTable'
import { StatusBadge } from '../StatusBadge'
import { EVENT_LIFECYCLE, EVENT_STATUS } from '@/lib/status'

describe('Markdown', () => {
  it('never shows raw markdown symbols', () => {
    const { container } = render(<Markdown>{'## Rules\n\n**Bold** and a [link](https://orin.app)'}</Markdown>)
    expect(container.textContent).not.toContain('**')
    expect(container.textContent).not.toContain('##')
    expect(screen.getByText('Bold').tagName).toBe('STRONG')
    expect(screen.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer')
  })
  it('does not render raw HTML', () => {
    const { container } = render(<Markdown>{'<img src=x onerror="alert(1)">'}</Markdown>)
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('StatusBadge', () => {
  it('has a label for every lifecycle state', () => {
    for (const status of EVENT_LIFECYCLE) {
      const { unmount } = render(<StatusBadge status={status} />)
      expect(screen.getByText(EVENT_STATUS[status].label)).toBeInTheDocument()
      unmount()
    }
  })
})

describe('ResponsiveTable', () => {
  const columns = [
    { key: 'name', header: 'Name', cell: (r: { id: string; name: string }) => r.name },
  ]
  it('shows the loading slot while rows are undefined', () => {
    render(<ResponsiveTable columns={columns} rows={undefined} rowKey={(r) => r.id} loading={<p>loading</p>} />)
    expect(screen.getByText('loading')).toBeInTheDocument()
  })
  it('shows the empty slot for an empty list', () => {
    render(
      <ResponsiveTable
        columns={columns}
        rows={[]}
        rowKey={(r) => r.id}
        empty={<EmptyState icon={Inbox} title="Nothing yet" />}
      />,
    )
    expect(screen.getByText('Nothing yet')).toBeInTheDocument()
  })
  it('renders each row as a table row and a mobile card', () => {
    render(<ResponsiveTable columns={columns} rows={[{ id: '1', name: 'HackNorth' }]} rowKey={(r) => r.id} />)
    expect(screen.getAllByText('HackNorth')).toHaveLength(2)
  })
})
