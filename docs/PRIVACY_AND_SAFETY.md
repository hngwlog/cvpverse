# Privacy and safety

Status: requirements and review plan, not legal advice or a completed compliance assessment. CVPverse is independent and does not verify school affiliation through login.

## Data and access principles

Collect and retain only data necessary for an explicitly described purpose. Persistent data belongs in PostgreSQL under server and database access controls; temporary guest preferences may stay in local storage. Use aliases and optional class information; do not display email, exact birthdate, student ID or private account details, and do not store real school IDs or exact dates of birth. No location tracking, scraping student records, age inference, public crush lists or popularity rankings. Retention periods, deletion/export procedures, consent records, access auditing and vendor arrangements remain decisions for review before external beta.

Guests can read permitted social content but cannot chat, post, upload, send gifts or enter restricted areas. Authentication only proves account control. Membership verification and age assurance are separate, unresolved processes; neither Google login nor an alias proves either. Unknown age or eligibility is restricted. Verification should disclose the minimum decision necessary, avoid collecting unnecessary evidence, and include a review and appeal route. Do not implement an assurance claim until its method and safeguards are approved.

## Safeguards and operations

No adult/minor romantic matching or private one-to-one adult/minor messaging. Minors receive safeguarded group-based, non-romantic activities. Optional romantic matching is adult-only, mutual, opt-in and off by default; verified age assurance, moderation and separate approval are prerequisites. Unready social features, public UGC, messaging and rewards also default off. Server and database enforce permissions independently of flags and UI; validate uploads and network inputs, cap payloads, rate-limit abuse, sanitize text and audit authorized admin actions.

Before enabling social features, establish trained moderation capacity, reporting and blocking, triage and escalation, appeals, incident response, abuse prevention and a documented response for urgent child-safety concerns. Define who can access reports, retention, audit and deletion. For memories and uploads, establish consent and removal processes for depicted or mentioned people. If safe youth moderation is not ready, restrict any beta to adults with appropriate assurance rather than assume safety.

## Vietnamese requirements review before external beta

1. Identify applicable Vietnamese privacy, personal-data and child-safety requirements with qualified local counsel, including current rules for consent, minors, cross-border processing and incident notification; do not assume a particular legal outcome here.
2. Map actual data flows, purposes, vendors, transfers, age and membership decisions, retention and deletion; assess risks and document mitigations.
3. Review Vietnamese notices, consent and withdrawal, access/deletion requests, parental involvement where required, moderation and incident procedures with counsel and operators.
4. Record decisions, owners, evidence and unresolved issues; test safeguards and obtain explicit operational approval before external beta. Reassess when law, features or vendors change.

Open questions include assurance methods, lawful bases, retention, vendor locations, reviewer staffing and appeals. These are blockers to enabling affected features, not facts established by this document.
