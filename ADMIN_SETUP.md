# User and officer access

The first Admin email is configured through `ORBIT_INITIAL_ADMIN_EMAIL` in
`.vscode/tasks.json`. Restart the API after changing it. If that email already
has an account, startup promotes it; otherwise, the configured email receives
the Admin role when it registers. Remove or change the bootstrap setting after
initial setup if it should no longer assign Admin access to new registrations.

Students can sign up and access the portal immediately. A person requesting
**Immigration officer** access creates an account in the signup page; their
request is saved as pending and they cannot sign in until an Admin decides it.
Admins sign in normally—the app reads their role from the database, with no
role selector.

In the Admin workspace, open **User access** to see accounts and pending officer
requests. **Allow** grants access and creates the officer table record; **Deny**
blocks sign-in, revokes active sessions, and removes any officer record. Admin
accounts cannot be changed from this list. Use **Add an Admin** to create a new
active Admin account with an initial password; share that password with the new
Admin over a secure channel. Approved officers can use case
management but cannot manage user access. Officer case access includes viewing
and downloading students' uploaded immigration documents and private case
conversations, so approve only authorized staff.

Students and approved staff can start a private conversation by entering the
other person's registered email on the Messages page. Historical case messages
remain available as read-only history. Private messages can include one PDF,
PNG, or JPEG attachment up to 8 MB.

The officer workflow is manual: download the student's files, submit them
through eCitizen in the officer's own session, then record the application
reference and status in Orbit. Orbit does not collect eCitizen credentials or
automate actions on the government portal. Case status changes and officer
messages are sent to the student's private portal conversation.
The officer workspace also provides a date-range document-submission report.
It counts uploaded files (not upload requests), distinct student submitters, and
per-day totals; the report can be downloaded as CSV.

After setting a student's application status to **Approved**, the officer can
post Equity Bank payment guidance and a PDF, PNG, or JPEG instructions file
(maximum 8 MB). The student receives a private portal message, downloads the
instructions from the Visa tracker, makes the payment, and uploads one bank
receipt (PDF, PNG, or JPEG, maximum 8 MB). A replacement receipt replaces the
previous upload. If the officer updates the payment instructions after a
receipt is submitted, Orbit marks the receipt as needing re-upload. Payment
files are private to the student and authorized officers.

## User profile and password

Students and officers can open **Profile** from the navigation or avatar to
update their display name and profile picture. Pictures must be PNG, JPEG, or
WebP and no larger than 2 MB; they are stored privately and served only to the
signed-in account. Email addresses are read-only. Password changes require the
current password and a new password of 10-128 characters; changing a password
signs out the account's other active sessions.

## Immigration status and expiry reminders

Students must enter their current immigration status type and pass expiry date
at first sign-in. Types include Student Pass, Visitor's Pass (Extension), Special
Pass, Work Permit, Dependant's Pass, and Other. They can update the type, date,
and notification choices later from the Visa tracker. The API derives whether
the pass is active or expired from its date. Reminders are scheduled for 60, 30,
and 7 days before expiry; an already expired pass receives an immediate alert.
In-app alerts are always available. Email, SMS, and WhatsApp deliveries remain
queued until their providers are configured. Students must explicitly opt in
to each external channel; SMS/WhatsApp also require an international-format
mobile number.

Officers select the application type in Case management. Students can see both
their current immigration status type and the application type being processed
in the Visa tracker. Selecting Other requires a short description.

Configure outbound provider settings in the API process environment; do not
put credentials in source code or `.vscode/tasks.json`:

```sh
ORBIT_SMTP_HOST=
ORBIT_SMTP_PORT=587
ORBIT_SMTP_USERNAME=
ORBIT_SMTP_PASSWORD=
ORBIT_SMTP_FROM=

ORBIT_AT_USERNAME=
ORBIT_AT_API_KEY=
ORBIT_AT_SENDER_ID=

ORBIT_META_GRAPH_VERSION=
ORBIT_META_WHATSAPP_TOKEN=
ORBIT_META_WHATSAPP_PHONE_NUMBER_ID=
ORBIT_META_WHATSAPP_TEMPLATE_NAME=
ORBIT_META_WHATSAPP_TEMPLATE_LANGUAGE=en_US
```

Email requires SMTP host/from values (and both username/password if the relay
requires authentication). SMS uses Africa's Talking. WhatsApp uses Meta's
Cloud API and requires an approved utility template configured with two body
parameters: the expiry date and the reminder text. Students must opt in before
external messages are queued. Provider failures are logged and retried up to
five times; missing provider configuration leaves messages queued rather than
pretending they were sent.

The Documents page uses the Kenyan eFNS student-pass requirements published at
<https://fns.immigration.go.ke/infopack/passes/studentpass>. Requirements vary by
application type and circumstances; students should confirm the current
checklist in eFNS before applying. Orbit stores and reviews uploaded files but
does not submit an immigration application.
