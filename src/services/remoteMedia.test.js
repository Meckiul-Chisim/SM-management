// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mediaPath, setMediaScope } from './remoteMedia.js'

describe('where attached files are kept', () => {
  it('uses the person\'s own folder in a personal workspace', () => {
    setMediaScope('')
    expect(mediaPath('user-1', 'file-1')).toBe('user-1/file-1')
  })
  it('uses the team folder while a team workspace is open, and switches back', () => {
    setMediaScope('team-9')
    expect(mediaPath('user-1', 'file-1')).toBe('team/team-9/file-1')
    setMediaScope('')
    expect(mediaPath('user-1', 'file-1')).toBe('user-1/file-1')
  })
})

describe('migration 0014', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0014_team_media.sql', import.meta.url), 'utf8')
  it('lets only writers add or delete, members read, and deletes nothing', () => {
    expect(sql).toMatch(/add team media[\s\S]*in \('owner', 'editor', 'approver'\)/)
    expect(sql).toMatch(/delete team media[\s\S]*in \('owner', 'editor', 'approver'\)/)
    expect(sql).toMatch(/read team media[\s\S]*is not null/)
    expect(sql).not.toMatch(/drop table|delete from|truncate/i)
  })
  it('guards the team id cast so a bad path matches nothing', () => {
    expect(sql).toContain("~* '^[0-9a-f]{8}")
  })
})
