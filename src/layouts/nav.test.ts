import { House as Home } from '@phosphor-icons/react'
import { activeItem, activeTab, sectionOpen } from './nav'

describe('activeItem', () => {
  const sections = [
    {
      items: [
        { to: '/organizer', label: 'Command Centre', icon: Home, end: true },
        { to: '/organizer/events/new', label: 'Create event', icon: Home },
        { to: '/explore', label: 'Radar', icon: Home },
      ],
    },
  ]
  it('picks the longest matching path and respects end', () => {
    expect(activeItem(sections, '/organizer')?.label).toBe('Command Centre')
    expect(activeItem(sections, '/organizer/events/new')?.label).toBe('Create event')
    expect(activeItem(sections, '/organizer/events/123')).toBeUndefined()
    expect(activeItem(sections, '/explore/x')?.label).toBe('Radar')
  })
})

describe('sectionOpen', () => {
  const folded = { title: 'My work', collapsed: true, items: [{ to: '/teams', label: 'Teams', icon: {} as never }] }
  it('keeps plain sections open', () => {
    expect(sectionOpen({ items: folded.items }, '/home', false)).toBe(true)
  })
  it('folds a collapsed section until asked, or until the page is inside it', () => {
    expect(sectionOpen(folded, '/home', false)).toBe(false)
    expect(sectionOpen(folded, '/home', true)).toBe(true)
    expect(sectionOpen(folded, '/teams/abc', false)).toBe(true)
  })
})

describe('tabs', () => {
  const sections = [
    {
      items: [
        { to: '/home', label: 'Home', icon: Home },
        { to: '/journey', label: 'My events', icon: Home, tabs: [{ to: '/journey', label: 'Overview' }, { to: '/teams', label: 'Teams' }] },
        { to: '/profile', label: 'Profile', icon: Home, tabs: [{ to: '/certificates', label: 'Certificates' }] },
      ],
    },
  ]
  it('marks the menu link active on its tab pages', () => {
    expect(activeItem(sections, '/teams/abc')?.label).toBe('My events')
    expect(activeTab(activeItem(sections, '/teams/abc'), '/teams/abc')?.label).toBe('Teams')
    expect(activeItem(sections, '/certificates')?.label).toBe('Profile')
    expect(activeItem(sections, '/home')?.label).toBe('Home')
  })
  it('lets a longer tab path beat another item with a shorter direct match', () => {
    const s = [{ items: [
      { to: '/a', label: 'A', icon: Home, tabs: [{ to: '/a/b/c', label: 'Deep' }] },
      { to: '/a/b', label: 'B', icon: Home },
    ] }]
    expect(activeItem(s, '/a/b/c')?.label).toBe('A')
  })
})
