# Database rule tests

`team_workspaces.setup.sql` builds a throwaway Postgres with stand-ins for Supabase's `auth`
schema and roles. Run it against a LOCAL database only, never a real project:

```sh
createdb t
psql -d t -v ON_ERROR_STOP=1 -f supabase/tests/team_workspaces.setup.sql
psql -d t -v ON_ERROR_STOP=1 -f supabase/migrations/0006_workspace_quotas.sql
psql -d t -v ON_ERROR_STOP=1 -f supabase/migrations/0010_team_workspaces.sql
```

Then act as a person with `set role authenticated; select set_config('app.uid', '<uuid>', false);`.
Checked when migration 0010 was written: viewers and outsiders cannot update the team workspace,
editors cannot approve or forge an approval, approvers can, seats follow the owner's plan,
and the browser cannot write members, teams or invites or read invites.
