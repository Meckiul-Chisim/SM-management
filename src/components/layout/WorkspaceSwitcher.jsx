import { useTeams } from '../../hooks/useTeams.js'

// Chooses between the personal workspace and the person's teams. Shown only when they belong
// to at least one team, so everyone else sees no change.
function WorkspaceSwitcher({ className = '' }) {
  const { teams, activeTeamId, setActiveTeamId } = useTeams()
  if (teams.length === 0) return null
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[0.6875rem] font-semibold uppercase tracking-[.12em] text-muted">Switch to</span>
      <select
        value={activeTeamId}
        onChange={(event) => setActiveTeamId(event.target.value)}
        className="w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm font-medium text-ink"
      >
        <option value="">Personal</option>
        {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
      </select>
    </label>
  )
}

export default WorkspaceSwitcher
