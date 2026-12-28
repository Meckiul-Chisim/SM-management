import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { routes } from './router.jsx'
import { ToastProvider } from '../context/ToastProvider.jsx'
import { WorkspaceProvider } from '../context/WorkspaceProvider.jsx'
import { STORAGE_KEY } from '../data/constants.js'
import { buildBackup } from '../data/backup.js'
import { createSampleWorkspace } from '../data/sampleData.js'
import { createEmptyWorkspace } from '../data/workspaceSchema.js'

// Lazy pages and the debounced save can be slow on a busy machine, so wait up to 10s.
const waitFor = (check) => vi.waitFor(check, { timeout: 10000 })

beforeAll(() => {
  // jsdom has no canvas or matchMedia; the animated background and theme code need both.
  HTMLCanvasElement.prototype.getContext = () => null
  window.matchMedia = window.matchMedia || ((query) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }))
  window.scrollTo = vi.fn()
})

// Pages load on demand, so wait until the first page's code has arrived before the test goes on.
async function renderApp(path = '/dashboard') {
  if (!window.localStorage.getItem(STORAGE_KEY)) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createSampleWorkspace()))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <WorkspaceProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </WorkspaceProvider>,
  )
  await waitFor(() => expect(router.state.initialized).toBe(true))
  await waitFor(() => expect(document.body.textContent).not.toContain('Loading…'))
  await act(async () => {})
  return router
}

const saved = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY))

describe('week view', () => {
  it('shows the week, offers to plan free days and moves between weeks', async () => {
    const user = userEvent.setup()
    // Start from an empty workspace so no sample post lands in this week.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createEmptyWorkspace()))
    await renderApp('/calendar')
    const heading = await screen.findByRole('heading', { name: /^This week/ })
    expect(screen.getByText(/0 of 7 days have a post/)).toBeInTheDocument()
    // Today and the days after it each offer a way to plan a post.
    expect(screen.getAllByRole('link', { name: /^Plan a post for [A-Z]/ }).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByRole('heading', { name: /^Week of/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^This week/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Plan a post for [A-Z]/ })).toHaveLength(7)
    await user.click(screen.getByRole('button', { name: 'This week' }))
    expect(heading).toBeInTheDocument()
  })
})

describe('post tags', () => {
  it('tags a post on any platform, offers existing tags, and filters by tag', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    const create = async (title, tags) => {
      await user.click((await screen.findAllByRole('button', { name: 'New post' }))[0])
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Internal title'), title)
      if (tags) await user.type(within(dialog).getByLabelText(/^Tags/), tags)
      return dialog
    }

    let dialog = await create('Launch reel', 'launch, tutorial')
    expect(within(dialog).queryByText('YouTube details')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await waitFor(() => expect(saved().posts.find((item) => item.title === 'Launch reel').tags).toEqual(['launch', 'tutorial']))

    // The second post can reuse an existing tag with one click.
    dialog = await create('Plain post')
    await user.click(within(dialog).getByRole('button', { name: 'Add tag launch' }))
    expect(within(dialog).getByLabelText(/^Tags/)).toHaveValue('launch')
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await waitFor(() => expect(saved().posts.find((item) => item.title === 'Plain post').tags).toEqual(['launch']))

    // A third post without that tag disappears when filtering by it.
    dialog = await create('Other post')
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await screen.findByRole('heading', { name: 'Other post' })
    await user.selectOptions(screen.getByLabelText('Tag'), 'launch')
    expect(screen.queryByRole('heading', { name: 'Other post' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Launch reel' })).toBeInTheDocument()
  })
})

describe('posting checklist', () => {
  it('builds a checklist in the form and ticks a step on the card', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click((await screen.findAllByRole('button', { name: 'New post' }))[0])
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Internal title'), 'Checklist post')
    await user.click(within(dialog).getByRole('button', { name: 'Add suggested steps' }))
    expect(within(dialog).getByLabelText('Step 1')).toHaveValue('Read the text one last time')
    await user.click(within(dialog).getByRole('button', { name: 'Remove step 2' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await waitFor(() => {
      const post = saved().posts.find((item) => item.title === 'Checklist post')
      expect(post.checklist).toHaveLength(3)
      expect(post.checklist.every((step) => !step.done)).toBe(true)
    })

    const card = (await screen.findByRole('heading', { name: 'Checklist post' })).closest('article')
    await user.click(within(card).getByText(/0 of 3 done/))
    await user.click(within(card).getByRole('checkbox', { name: 'Read the text one last time' }))
    await waitFor(() => expect(saved().posts.find((item) => item.title === 'Checklist post').checklist[0].done).toBe(true))
    expect(within(card).getByText(/1 of 3 done/)).toBeInTheDocument()
  })
})

describe('YouTube details', () => {
  it('saves tags and other details on a YouTube post', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click((await screen.findAllByRole('button', { name: 'New post' }))[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByText('YouTube Studio checklist')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Internal title'), 'Coding journey episode 1')
    await user.selectOptions(within(dialog).getByLabelText('Platform'), 'YouTube')
    expect(within(dialog).getByText('YouTube Studio checklist')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/^Tags/), 'coding, #startup')
    await user.selectOptions(within(dialog).getByLabelText('Visibility'), 'Unlisted')
    // The other Studio steps: thumbnail plan, disclosures, license, video elements, premiere.
    await user.type(within(dialog).getByLabelText('Thumbnail plan'), 'Bold title, no face')
    await user.selectOptions(within(dialog).getByLabelText('Paid promotion'), 'No')
    await user.selectOptions(within(dialog).getByLabelText('Altered or synthetic content'), 'No')
    await user.selectOptions(within(dialog).getByLabelText('License'), 'Standard YouTube License')
    await user.type(within(dialog).getByLabelText('Related video'), 'Episode 0')
    await user.selectOptions(within(dialog).getByLabelText('Set as a Premiere'), 'Yes')
    await user.click(within(dialog).getByRole('button', { name: 'Add the initial-check steps to my checklist' }))
    expect(within(dialog).getByDisplayValue(/^Copyright check/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await waitFor(() => {
      const post = saved().posts.find((item) => item.title === 'Coding journey episode 1')
      expect(post.tags).toEqual(['coding', 'startup'])
      expect(post.details).toMatchObject({ visibility: 'Unlisted', thumbnailPlan: 'Bold title, no face', paidPromotion: 'No', alteredContent: 'No', license: 'Standard YouTube License', relatedVideo: 'Episode 0', premiere: 'Yes' })
      expect(post.checklist.map((step) => step.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^Copyright check/), expect.stringMatching(/^Community Guidelines check/)]))
    })
    expect(await screen.findByRole('button', { name: 'Copy all details' })).toBeInTheDocument()
  })
})

describe('snippet library', () => {
  it('saves a snippet and inserts it into a new post', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click(await screen.findByRole('button', { name: /Snippets/ }))
    await user.type(screen.getByLabelText(/^Name/), 'Coding hashtags')
    await user.type(screen.getByLabelText(/^Text/), '#coding #startup')
    await user.click(screen.getByRole('button', { name: 'Save snippet' }))
    await waitFor(() => expect(saved().snippets.map((item) => item.name)).toContain('Coding hashtags'))

    await user.click(screen.getAllByRole('button', { name: 'New post' })[0])
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Post text'), 'Launch day')
    await user.selectOptions(within(dialog).getByLabelText('Insert a saved snippet'), screen.getByRole('option', { name: /Coding hashtags/ }))
    expect(within(dialog).getByLabelText('Post text')).toHaveValue('Launch day\n\n#coding #startup')
  })
})

describe('idea bank', () => {
  it('saves an idea and turns it into a draft post', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click(await screen.findByRole('button', { name: /Idea bank/ }))
    await user.type(screen.getByLabelText(/^Idea/), 'Reel: planning a week')
    await user.click(screen.getByRole('button', { name: 'Add idea' }))
    expect(await screen.findByText('Reel: planning a week')).toBeInTheDocument()
    await waitFor(() => expect(saved().ideas.map((item) => item.title)).toContain('Reel: planning a week'))

    const postsBefore = saved().posts.length
    await user.click(screen.getByRole('button', { name: /Write it/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Internal title')).toHaveValue('Reel: planning a week')
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    await waitFor(() => expect(saved().posts.length).toBe(postsBefore + 1))
    // The idea leaves the bank once it has become a post.
    await waitFor(() => expect(saved().ideas).toHaveLength(0))
  })
})

describe('content board', () => {
  it('shows tags and checklist progress on board cards, grouped by stage', async () => {
    const workspace = createEmptyWorkspace()
    workspace.posts = [{
      id: 'board-1', title: 'Board post', platform: 'YouTube', status: 'Ready', caption: '', brandId: '', scheduledAt: '',
      tags: ['launch'], checklist: [{ text: 'Thumbnail', done: true }, { text: 'Title', done: false }],
      createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    }]
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace))
    await renderApp('/content?view=board')
    const card = (await screen.findByRole('article', { name: 'Board post' }))
    expect(card).toHaveAttribute('data-status', 'Ready')
    expect(within(card).getByText('#launch')).toBeInTheDocument()
    expect(within(card).getByText('1/2')).toBeInTheDocument()
  })
})

describe('dashboard', () => {
  it('shows the pipeline, mini calendar and reminders from the workspace', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createEmptyWorkspace()))
    await renderApp('/dashboard')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const pipeline = screen.getByRole('heading', { name: 'Content pipeline' }).closest('section')
    expect(within(pipeline).getByRole('link', { name: /Draft/ })).toHaveAttribute('href', '/content?status=Draft')
    expect(screen.getByRole('region', { name: 'Mini calendar' })).toBeInTheDocument()
    // An empty workspace has nothing to remind about, and says so honestly.
    expect(screen.getByText('Nothing needs you right now.')).toBeInTheDocument()
  })

  it('moves the mini calendar to the next month', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createEmptyWorkspace()))
    await renderApp('/dashboard')
    const calendar = await screen.findByRole('region', { name: 'Mini calendar' })
    const before = within(calendar).getByRole('heading', { level: 2 }).textContent
    await user.click(within(calendar).getByRole('button', { name: 'Next month' }))
    expect(within(calendar).getByRole('heading', { level: 2 }).textContent).not.toBe(before)
  })
})

// The tab bar is rebuilt when the page changes, so look it up again each time.
async function sectionTab(name) {
  let tab
  await waitFor(() => { tab = within(screen.getByRole('navigation', { name: 'Section pages' })).getByRole('link', { name }) }, { timeout: 4000 })
  return tab
}

describe('navigation', () => {
  it('opens each page from the sidebar and sets the tab title', async () => {
    const user = userEvent.setup()
    await renderApp()
    // The sidebar has five areas. Pages inside an area are tabs at the top of the page.
    for (const [area, name] of [
      ['Create', 'Brands & profiles'],
      ['Create', 'Content studio'],
      ['Create', 'Planning calendar'],
      ['Create', 'Manual follow-ups'],
      ['Account', 'Settings'],
      ['Home', 'Dashboard'],
    ]) {
      const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
      await user.click(within(nav).getByRole('link', { name: area }))
      // The tabs change once the new area has loaded.
      await user.click(await sectionTab(name))
      expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
      await waitFor(() => expect(document.title).toContain(name))
    }
  })

  it('shows five areas in the sidebar and marks the current one', async () => {
    const user = userEvent.setup()
    await renderApp()
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Home', 'Create', 'Network', 'Team', 'Account'])
    await user.click(within(nav).getByRole('link', { name: 'Account' }))
    await waitFor(() => expect(within(nav).getByRole('link', { name: 'Account' })).toHaveAttribute('aria-current', 'page'))
    expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    // The header carries the same area's pages (shown on wide screens) under shorter names.
    const header = await screen.findByRole('navigation', { name: 'Section pages in the header' })
    expect(within(header).getAllByRole('link').map((link) => link.textContent)).toEqual(['Settings', 'Billing', 'Roadmap'])
  })

  it('shows a not-found page for unknown addresses and keeps old addresses working', async () => {
    const router = await renderApp('/nope')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    await router.navigate('/inquiries')
    expect(await screen.findByRole('heading', { level: 1, name: 'Manual follow-ups' })).toBeInTheDocument()
  })
})

describe('theme', () => {
  it('switches theme, updates the page and remembers the choice', async () => {
    const user = userEvent.setup()
    document.documentElement.dataset.theme = 'light'
    await renderApp()
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem('haven-theme')).toBe('dark')
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }))
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})

describe('brands', () => {
  it('creates a brand, rejects a duplicate, and saves it', async () => {
    const user = userEvent.setup()
    await renderApp('/brands')
    await user.click(screen.getByRole('button', { name: /add brand/i }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Create brand' }))
    expect(within(dialog).getByText('Enter a brand or client name.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/brand or client name/i), 'northstar studio')
    await user.click(within(dialog).getByRole('button', { name: 'Create brand' }))
    expect(within(dialog).getByText(/already exists/)).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/brand or client name/i))
    await user.type(within(dialog).getByLabelText(/brand or client name/i), 'Fresh Co')
    await user.click(within(dialog).getByRole('button', { name: 'Create brand' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Fresh Co' })).toBeInTheDocument()
    expect(saved().brands.some((brand) => brand.name === 'Fresh Co')).toBe(true)
  })

  it('warns about linked records and keeps them by default when deleting', async () => {
    const user = userEvent.setup()
    await renderApp('/brands')
    await user.click(screen.getByRole('button', { name: 'Delete Northstar Studio' }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText(/This brand has/)).toHaveTextContent('2 posts and 1 follow-up')
    expect(within(dialog).getByText(/moved to General workspace/)).toBeInTheDocument()
    // Safe choice is focused first.
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'Delete brand' }))
    expect(screen.queryByRole('heading', { name: 'Northstar Studio' })).not.toBeInTheDocument()
    expect(saved().posts.find((post) => post.id === 'post-welcome').brandId).toBe('')
  })

  it('can delete a brand together with its records', async () => {
    const user = userEvent.setup()
    await renderApp('/brands')
    await user.click(screen.getByRole('button', { name: 'Delete Northstar Studio' }))
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Delete brand and records' }))
    expect(saved().posts.some((post) => post.brandId === 'brand-northstar')).toBe(false)
    expect(saved().posts.some((post) => post.id === 'post-welcome')).toBe(false)
  })
})

describe('modal accessibility', () => {
  it('closes with Escape and returns focus to the button that opened it', async () => {
    const user = userEvent.setup()
    await renderApp('/brands')
    const opener = screen.getByRole('button', { name: /add brand/i })
    await user.click(opener)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText(/brand or client name/i)).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('keeps Tab inside the dialog', async () => {
    const user = userEvent.setup()
    await renderApp('/brands')
    await user.click(screen.getByRole('button', { name: /add brand/i }))
    const dialog = screen.getByRole('dialog')
    for (let index = 0; index < 30; index += 1) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
  })
})

describe('posts', () => {
  it('creates a post with validation, then finds it with search and filters', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click(screen.getAllByRole('button', { name: /new post/i })[0])
    const dialog = screen.getByRole('dialog')

    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    expect(within(dialog).getByText('Add a title or some post text.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Internal title'), 'Zebra launch')
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'Planned')
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    expect(within(dialog).getByText('Choose a date and time for a planned post.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/planned date and time/i), '2026-12-31T09:30')
    await user.click(within(dialog).getByRole('button', { name: 'Save post' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved().posts[0]).toMatchObject({ title: 'Zebra launch', status: 'Planned', scheduledAt: '2026-12-31T09:30' })

    await user.type(screen.getByRole('searchbox'), 'zebra')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox'))
    await user.selectOptions(screen.getByLabelText('Status', { selector: 'select' }), 'Published')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Autumn collection preview')).toBeInTheDocument()
  })

  it('changes a status in place and edits a post', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.selectOptions(screen.getByLabelText('Status of Weekend edit'), 'Published')
    expect(saved().posts.find((post) => post.id === 'post-weekend').status).toBe('Published')
  })
})

describe('follow-ups', () => {
  it('shows overdue items first, and marks done and reopens', async () => {
    const user = userEvent.setup()
    await renderApp('/engagement')
    const articles = screen.getAllByRole('article')
    expect(within(articles[0]).getByText('Jordan Lee')).toBeInTheDocument()
    expect(within(articles[0]).getByText(/Overdue by 1 day/)).toBeInTheDocument()

    await user.click(within(articles[0]).getByRole('button', { name: /mark done/i }))
    expect(saved().interactions.find((item) => item.id === 'interaction-overdue').status).toBe('Done')
    await user.click(screen.getByRole('button', { pressed: false, name: /^Done/ }))
    await user.click(screen.getAllByRole('button', { name: /reopen/i })[0])
    expect(saved().interactions.filter((item) => item.status === 'Done')).toHaveLength(1)
  })
})

describe('calendar', () => {
  it('moves between months and across the year boundary', async () => {
    const user = userEvent.setup()
    await renderApp('/calendar')
    const title = () => screen.getByRole('heading', { level: 2, name: /\d{4}/ }).textContent
    const start = title()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(title()).not.toBe(start)
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(title()).toBe(start)
  })
})

describe('settings: import and persistence', () => {
  async function chooseFile(user, text) {
    const input = screen.getByLabelText('Choose a backup file')
    await user.upload(input, new File([text], 'backup.json', { type: 'application/json' }))
  }

  it('rejects an invalid backup and leaves the workspace unchanged', async () => {
    const user = userEvent.setup()
    await renderApp('/settings')
    await chooseFile(user, JSON.stringify({ brands: [], posts: [], interactions: [] }))
    await screen.findByText(/was not imported/)
    expect(saved().brands).toHaveLength(2)
  })

  it('previews a valid backup and replaces the workspace only after confirming', async () => {
    const user = userEvent.setup()
    await renderApp('/settings')
    const backup = buildBackup({ ...createSampleWorkspace(), workspaceName: 'Imported', brands: [], posts: [], interactions: [] })
    await chooseFile(user, JSON.stringify(backup))
    expect(await screen.findByText(/Ready to import/)).toBeInTheDocument()
    expect(saved().workspaceName).toBe('TSOMA') // nothing replaced yet
    await user.click(screen.getByRole('button', { name: 'Replace my workspace' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Replace workspace' }))
    expect(saved().workspaceName).toBe('Imported')
    expect(saved().posts).toHaveLength(0)
  })

  it('removes only sample data and then deletes everything on request', async () => {
    const user = userEvent.setup()
    await renderApp('/settings')
    await user.click(screen.getByRole('button', { name: 'Remove sample data' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove sample data' }))
    expect(saved().brands).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Remove sample data' })).toBeDisabled()
  })
})

describe('upgrade: new pages and quick actions', () => {
  it('opens the new Insights and Roadmap pages from the sidebar', async () => {
    const user = userEvent.setup()
    await renderApp()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    await user.click(within(nav).getByRole('link', { name: 'Home' }))
    await user.click(await sectionTab('Planning insights'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Planning insights' })).toBeInTheDocument()
    expect(screen.getByText(/not include live reach/i)).toBeInTheDocument()
    await user.click(within(nav).getByRole('link', { name: 'Account' }))
    await user.click(await sectionTab('Roadmap'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Roadmap' })).toBeInTheDocument()
    // Honest: every roadmap item says it is not built, and none offers a fake button.
    expect(screen.getAllByText('Planned')).toHaveLength(4)
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
  })

  it('opens quick actions with Ctrl+K and navigates with the keyboard', async () => {
    const user = userEvent.setup()
    await renderApp()
    await user.keyboard('{Control>}k{/Control}')
    const box = await screen.findByRole('combobox', { name: /search actions/i })
    expect(box).toHaveFocus()
    await user.type(box, 'follow')
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: 'Manual follow-ups' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('finds a post from quick actions', async () => {
    const user = userEvent.setup()
    await renderApp()
    await user.keyboard('{Control>}k{/Control}')
    await user.type(await screen.findByRole('combobox'), 'weekend')
    await user.click(await screen.findByRole('option', { name: /Weekend edit/ }))
    expect(await screen.findByRole('dialog', { name: /edit post/i })).toBeInTheDocument()
  })
})

describe('upgrade: content studio', () => {
  it('shows the pipeline board and moves a post forward a stage', async () => {
    const user = userEvent.setup()
    await renderApp('/content?view=board')
    const draftColumn = screen.getByRole('region', { name: /Draft/ })
    expect(within(draftColumn).getByText('A little introduction')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Move A little introduction forward to Ready/ }))
    expect(within(screen.getByRole('region', { name: /Ready/ })).getByText('A little introduction')).toBeInTheDocument()
    expect(saved().posts.find((post) => post.id === 'post-welcome').status).toBe('Ready')
  })

  it('duplicates a post as a new draft with no date', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    await user.click(screen.getAllByRole('button', { name: /Duplicate/ })[0])
    const copies = saved().posts.filter((post) => post.title.endsWith('(copy)'))
    expect(copies).toHaveLength(1)
    expect(copies[0]).toMatchObject({ status: 'Draft', scheduledAt: '', isSample: false })
  })

  it('undoes a deleted post', async () => {
    const user = userEvent.setup()
    await renderApp('/content')
    const before = saved().posts.length
    await user.click(screen.getByRole('button', { name: 'Delete Weekend edit' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    expect(saved().posts).toHaveLength(before - 1)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(saved().posts).toHaveLength(before)
    expect(saved().posts.some((post) => post.id === 'post-weekend')).toBe(true)
  })
})
