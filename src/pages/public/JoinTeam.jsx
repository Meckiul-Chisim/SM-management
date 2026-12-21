import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button.jsx'
import ButtonLink from '../../components/ui/ButtonLink.jsx'
import Card from '../../components/ui/Card.jsx'
import Notice from '../../components/ui/Notice.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js'
import { useTeams } from '../../hooks/useTeams.js'
import { useToast } from '../../hooks/useToast.js'
import { acceptInvite } from '../../services/teamsApi.js'

// Where an invite link lands. Joining needs an account; the link itself is the permission.
function JoinTeam() {
  useDocumentTitle('Join a team')
  const { token } = useParams()
  const { configured, loading, user, getToken } = useAuth()
  const { refresh, setActiveTeamId } = useTeams()
  const navigate = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const next = encodeURIComponent(`/join/${token}`)

  async function join() {
    setBusy(true)
    setProblem('')
    try {
      const result = await acceptInvite(await getToken(), token)
      await refresh()
      setActiveTeamId(result.teamId)
      toast.show(result.alreadyMember ? 'You are already in this team.' : 'You joined the team.')
      navigate('/dashboard', { replace: true })
    } catch (failure) {
      setProblem(failure.message)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg py-12">
      <Card className="p-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">Join a team workspace</h1>
        {!configured && <Notice tone="info" className="mt-4">Accounts are not set up on this site, so invites cannot be used.</Notice>}
        {configured && loading && <div role="status" aria-label="Loading" className="skeleton mt-4 h-10" />}
        {configured && !loading && !user && (
          <>
            <p className="mt-2 text-sm text-muted">You have been invited to a team workspace. Sign in or create an account to accept.</p>
            <div className="mt-4 flex gap-2">
              <ButtonLink to={`/login?next=${next}`}>Sign in</ButtonLink>
              <ButtonLink to={`/signup?next=${next}`} variant="secondary">Create account</ButtonLink>
            </div>
          </>
        )}
        {configured && !loading && user && (
          <>
            <p className="mt-2 text-sm text-muted">You are signed in as {user.email}. Accepting adds you to the team with the role the owner chose.</p>
            {problem && <p role="alert" className="mt-3 text-sm font-medium text-danger">{problem}</p>}
            <div className="mt-4"><Button onClick={join} disabled={busy}>Join team</Button></div>
          </>
        )}
      </Card>
    </div>
  )
}

export default JoinTeam
