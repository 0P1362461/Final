# Document review access

The portal grants document-review access only to existing accounts whose email
addresses are listed in the `ORBIT_ADMIN_EMAILS` environment variable. Use
comma-separated addresses and restart the database API after changing the value:

```sh
export ORBIT_ADMIN_EMAILS="advisor@example.edu,staff@example.edu"
python3 server.py
```

Each listed reviewer can choose **Immigration officer** on the signup page and
create an account with that exact email, then sign in with the account. The
server rejects officer signup for any email not in the allowlist; choosing the
officer option does not itself grant access. Listed reviewers see **Case
management** in the navigation. Do not configure student addresses as
reviewers: reviewers can view and download every student's uploaded
immigration document and private case conversation. With the variable unset or
empty, no account has reviewer access.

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
