# App admin access

Admin access uses the existing `profiles.role` and `is_admin()` database helper. GitHub roles do not grant app access. The browser guard controls navigation; server actions must independently check `is_admin()`.

For initial Arham and Ammar access, have the database owner verify the two app identities and prepare a reviewed, environment-specific bootstrap migration. Use the verified profile IDs in the private deployment process. Do not commit personal IDs or emails, expose a role setter to clients, or edit hosted tables by hand. Test the migration with synthetic accounts and verify normal users cannot update their own role. Subsequent changes require the same reviewed process.
