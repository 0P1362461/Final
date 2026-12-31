# User and officer access

The first Admin email is configured through `ORBIT_INITIAL_ADMIN_EMAIL` in
`.vscode/tasks.json`. Restart the API after changing it. If that email already
has an account, startup promotes it; otherwise, the configured email receives
the Admin role when it registers. Remove or change the bootstrap setting after
initial setup if it should no longer assign Admin access to new registrations.
A new first Admin enters the university name during signup. If the configured
email already has an account, set the shared name from **Profile** after signing
in. The name is used in the student portal; Admins can update it from
**Profile** or **Organization branding** in the Admin sidebar. Creating another
Admin uses the existing organization name.

## Multiple universities and organizations

This version isolates organizations by running a separate application/API
deployment and MySQL database for each one; it does not provide self-service
organization provisioning or tenant separation inside a shared database.
Provision each organization independently, give it its own hostname, and set
its database and bootstrap Admin environment variables, for example:

```sh
ORBIT_DB_HOST=
ORBIT_DB_PORT=3306
ORBIT_DB_USER=
ORBIT_DB_PASSWORD=
ORBIT_DB_NAME=organization_specific_database
ORBIT_INITIAL_ADMIN_EMAIL=admin@example.org
```

Never point deployments for different organizations at the same database.
The university name and all account, case, message, and document data are
stored in that deployment's database, so its Admins and users only see that
organization's data. The operator provisions each deployment; its first Admin
sets the university name during signup. Keep database credentials, notification
provider settings, backups, and access controls separate for each organization.

Students can sign up and access the portal immediately. A person requesting
**Immigration officer** access creates an account in the signup page; their
request is saved as pending and they cannot sign in until an Admin decides it.
Admins sign in normally—the app reads their role from the database, with no
role selector.

In the Admin workspace, open **Accounts** to see accounts and pending officer
requests. **Allow** grants access and creates the officer table record; **Deny**
blocks sign-in, revokes active sessions, and removes any officer record. Admin
accounts cannot be changed from this list. Use **Add an Admin** in the sidebar
to create a new active Admin account with an initial password; share that
password with the new Admin over a secure channel. Approved officers can use case
management but cannot manage user access. Officer case access includes viewing
and downloading students' uploaded immigration documents and private case
conversations, so approve only authorized staff.

Any active Admin can open **Organization branding** in the sidebar to customize
the university and portal names, logo, browser icon, preset or custom theme
colors, sign-in heading and message, and support contact details. Email
notifications can use an organization-specific sender display name, footer, and
support contacts;
the configured SMTP provider still controls the actual sender address. SMS
and WhatsApp sender identities remain controlled by their providers. Branding
applies only to that deployment and its database; the default branding remains
in place until an Admin changes and saves it.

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
update their display name and profile picture. Students can also edit their
university, program, program start date, and academic term. The term appears in
the header and defaults to Fall of the current year until a custom term is
saved. University, program, and start date appear on the **Your Next Chapter**
card on their overview. Immigration officers can edit their university or
organization and position. Pictures must be PNG, JPEG, or WebP and no larger
than 2 MB; they are stored privately and served only to the signed-in account.
Email addresses are read-only. Password changes require the current password
and a new password of 6-128 characters; changing a password signs out the
account's other active sessions.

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
ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_NAME=
ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_LANGUAGE=en_US
```

Email requires SMTP host/from values (and both username/password if the relay
requires authentication). SMS uses Africa's Talking. WhatsApp uses Meta's
Cloud API and requires an approved utility template configured with two body
parameters: the expiry date and the reminder text. Students must opt in before
external messages are queued. Provider failures are logged and retried up to
five times; missing provider configuration leaves messages queued rather than
pretending they were sent.

Orbit's assistant also shows personalized in-app reminders on each visit.
Students can separately opt in to email, SMS, or WhatsApp reminders from the
assistant page; these are combined into at most one message per selected channel
per day while an action is pending. This consent is separate from visa-expiry
notification preferences. When a student already receives visa-expiry
notifications on a channel, Orbit omits the expiry reminder from its external
message on that same channel while still including other pending actions. SMS
and WhatsApp require an international-format mobile number. WhatsApp Orbit reminders require their own approved utility
template with one body parameter containing the reminder text; configure its
name and optional language with `ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_NAME`
and `ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_LANGUAGE`. Unconfigured channel
reminders remain queued for that day and are not marked as sent.

The Documents page uses the Kenyan eFNS student-pass requirements published at
<https://fns.immigration.go.ke/infopack/passes/studentpass>. Requirements vary by
application type and circumstances; students should confirm the current
checklist in eFNS before applying. Orbit stores and reviews uploaded files but
does not submit an immigration application.
