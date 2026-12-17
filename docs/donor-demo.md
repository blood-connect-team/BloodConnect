# Four-donor demonstration

This demo uses real registration, database matching, acceptance and protected contacts. It does not send email or WhatsApp alerts. Matching cards refresh every 10 seconds; use Refresh when presenting.

Prepare one requester account without a donor profile and four separate, consenting test accounts. Use synthetic names, unique synthetic phone numbers and two O+ / two B+ donor profiles in Karachi. These groups are fictional demo inputs, never claims about a teammate's actual blood group. Do not publish account credentials or personal data. Register test accounts before the presentation; preview email login is rate limited, so do not repeatedly send login emails during rehearsal. The shared preview dev account is only one identity and cannot demonstrate four simultaneous users.

1. Keep the requester and donor accounts signed in on separate devices/browser profiles. Make all four donors available. On the requester account, create an O+ request for two units at a synthetic hospital.
2. Refresh the donor dashboards. Only the two O+ profiles should see the request. No requester phone or private reference appears before acceptance.
3. Click **I can donate**, read and confirm mutual contact sharing. The donor sees the requester contact; the requester opens **My requests → request details** to see the accepted donor. This is a contact commitment, not a completed donation or guaranteed unit.
4. Withdraw and check that both parties lose future contact access within the next refresh (10 seconds). Saved external numbers cannot be erased. Re-accept after fresh confirmation; there remains one response row.
5. Repeat with a B+ request. Only the two B+ donors see it. Pause an uncommitted donor's availability and refresh: new matching requests disappear. A previously accepted commitment stays visible so it can be withdrawn.
6. Cancel each demo request. Contacts and donor cards disappear on refresh. Clean up all active demo requests before finishing.

The automated database test `supabase/tests/database/donor_demo.test.sql` uses four isolated synthetic donor identities and rolls back everything. It verifies group isolation, direct-write enforcement, pair privacy, pause/re-acceptance, cancellation and effective deadline handling. It does not create hosted accounts. WhatsApp setup is tracked separately in #112; broader dispatch and response events remain in #23/#26.
