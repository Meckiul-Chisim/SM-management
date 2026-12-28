import { useEffect, useState } from 'react'
import Button from '../components/ui/Button.jsx'
import ButtonLink from '../components/ui/ButtonLink.jsx'
import Card from '../components/ui/Card.jsx'
import { TextareaField } from '../components/ui/Field.jsx'
import Notice from '../components/ui/Notice.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useDocumentTitle } from '../hooks/useDocumentTitle.js'
import { fetchMyProfile, saveMyProfile } from '../services/networkApi.js'

const TITLE = 'Your profile'
const BIO_LIMIT = 160

// The member's own public profile. It is off until they switch it on, and it needs a connected
// YouTube channel so the name shown is a channel they really own.
function MyProfile() {
  useDocumentTitle(TITLE)
  const { getToken } = useAuth()
  const [state, setState] = useState({ loading: true, profile: null, error: '' })
  const [bio, setBio] = useState('')
  const [isPublic, setPublic] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState({ tone: '', text: '' })

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const profile = await fetchMyProfile(await getToken())
        if (!active) return
        setState({ loading: false, profile, error: '' })
        setBio(profile.bio)
        setPublic(profile.public)
      } catch (failure) {
        if (active) setState({ loading: false, profile: null, error: failure.message })
      }
    })()
    return () => { active = false }
  }, [getToken])

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMessage({ tone: '', text: '' })
    try {
      const result = await saveMyProfile(await getToken(), { bio, isPublic })
      setBio(result.bio)
      setMessage({ tone: 'success', text: result.public ? 'Saved. Your profile is visible in the Network.' : 'Saved. Your profile is private.' })
    } catch (failure) {
      setMessage({ tone: 'danger', text: failure.message })
    } finally {
      setSaving(false)
    }
  }

  const profile = state.profile
  return (
    <>
      <PageHeader title={TITLE} eyebrow="Network" description="Choose whether other creators can find you. Nothing is shown until you switch it on." />
      {state.error && <Notice tone="danger" className="mb-4">{state.error}</Notice>}

      {profile && !profile.verified && (
        <Card className="p-5">
          <h2 className="text-base font-semibold text-ink">Connect your YouTube channel first</h2>
          <p className="mt-1 text-sm text-muted">A public profile uses the name of your connected channel, so people know it is really you. Connecting takes one tap and is read-only.</p>
          <ButtonLink to="/leaderboard" size="sm" className="mt-3">Go to the Leaderboard</ButtonLink>
        </Card>
      )}

      {profile?.verified && (
        <Card className="p-5">
          <form onSubmit={save} className="grid gap-4">
            <p className="text-sm text-muted">You appear as <strong className="text-ink">@{profile.handle}</strong>. Your email is never shown.</p>
            <TextareaField
              label="Short bio"
              rows={3}
              maxLength={BIO_LIMIT}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              hint={`${bio.length}/${BIO_LIMIT} characters. Plain text, no links.`}
            />
            <label className="flex items-start gap-3 text-sm text-ink">
              <input type="checkbox" className="mt-1" checked={isPublic} onChange={(event) => setPublic(event.target.checked)} />
              <span>Show my profile in the Network<span className="block text-xs text-muted">Other signed-in creators can see your channel name, bio, top video views and follower count, and can follow you.</span></span>
            </label>
            <div className="flex items-center gap-3">
              <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
              {message.text && <p role="status" className={`text-sm ${message.tone === 'danger' ? 'text-danger' : 'text-muted'}`}>{message.text}</p>}
            </div>
          </form>
        </Card>
      )}
    </>
  )
}

export default MyProfile
