# Ask Atlas CRM briefs — staging pilot
The existing signed-in Ask Atlas still answers questions using its workspace context. The new scheduled job creates a separate morning and evening snapshot in David. It never calls OpenAI, searches outside David, sends messages, or edits CRM records. Drafts are templates for the owner to review and personalize, not automated outreach.

## Test on an isolated Supabase project and Netlify staging site
1. Apply the repository migrations to the staging database. Do not point a staging site at production.
2. Create demo workspaces, add a member to only one, and seed a few qualified leads, overdue and due-today records, and an estimate marked sent.
3. As the database operator, insert an enabled row in `public.ask_atlas_brief_settings` for each demo workspace, using its organization UUID and an IANA time zone (e.g. `America/Chicago`). No workspace is configured by default.
4. Run `public.generate_ask_atlas_crm_briefs` as the staging service role with a timestamp that falls in the local 8 AM or 5 PM hour. Run it again with the same local slot to verify it doesn't create a second snapshot.
5. Sign in as the member and open David. Confirm their brief and suggested text appear, and verify a member of the other demo workspace cannot read those briefs.
6. To test scheduled generation on the staging site's scheduled-function environment, set `ASK_ATLAS_CRM_BRIEFS_ENABLED=true` there. The job checks every 15 minutes, but only writes one brief per local 8 AM or 5 PM slot. Leave the production flag unset.

The counts prioritize overdue, then due today, then open estimates, then leads without a logged first contact. Each opportunity appears in at most one bucket. A brief shows up to three example records per bucket. If data is stale or an action happened outside David, the brief only reflects what was recorded.
