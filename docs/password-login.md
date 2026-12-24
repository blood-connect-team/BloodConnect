# Login and password setup

The default login page accepts email and password. A normal login does not
send an email. New users choose Create account / set first password, verify
their email using the email link or code, then choose a password of at least
eight characters.

Existing email-only accounts use the same setup link once. Existing passwords
continue to work. Passwords are kept only in the active form and are never
included in the profile draft.

Forgot password uses Supabase's recovery email. Its redirect opens the password
screen for the authenticated user. Supabase validates the link and session.
The app verifies the current user with getUser before submitting updateUser.

Email confirmation must remain enabled. The production origin must be allowed
in Supabase Auth redirect URLs. The setup callback uses /login?mode=setup and
the recovery callback uses /login?mode=recovery.

Verify signup, invalid/expired verification, existing-account setup, wrong
password, successful login and recovery with local Supabase and Mailpit.
Do not send scripted login emails to previews. Never put real passwords or
verification links into test logs.
