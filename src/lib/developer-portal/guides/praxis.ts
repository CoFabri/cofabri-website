// src/lib/developer-portal/guides/praxis.ts
//
// Hand-written "Getting started" narrative for Praxis -- the conceptual material an OpenAPI
// spec's paths/schemas don't carry: auth model, signature verification (with runnable
// examples), the FHIR mapping table, and errors/limits/versioning. Per-endpoint reference
// content is NOT here: it's rendered fresh from Praxis's own /openapi.json instead, so it
// can't drift from the real route code the way a second hand-maintained copy would.
// Verified against docs/superpowers/specs/2026-09-24-praxis-public-api-design.md directly
// (sections 2-6), not summarized from memory.

import type { AppGuide } from './types';

export const praxisGuide: AppGuide = {
  appId: 'praxis',
  intro:
    'The Praxis API lets any EMR connect self-serve: hand patients off, receive clinical updates as signed FHIR R4 webhooks, and pull the same data on demand for backfill and recovery.',
  sections: [
    {
      id: 'quickstart',
      title: 'Quickstart',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Connect an EMR from the Praxis admin dashboard (Admin > EMR Connections, or Platform Admin > EMR Connections for CoFabri staff): name it, give it an HTTPS webhook URL, and choose which events to subscribe to. Connecting issues an API key and a webhook signing secret -- both are shown exactly once, so copy them immediately.',
        },
        {
          kind: 'paragraph',
          text: 'Send your first patient:',
        },
        {
          kind: 'code',
          language: 'bash',
          code:
            'curl -X POST https://praxisnp.co/api/v1/patients \\\n  -H "Authorization: Bearer prx_live_..." \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: handoff-1" \\\n  -d \'{\n    "externalPatientId": "your-emr-id-123",\n    "firstName": "Ada",\n    "lastName": "Lovelace",\n    "state": "CA",\n    "treatmentCategory": "weightLoss"\n  }\'',
        },
        {
          kind: 'paragraph',
          text: 'A `201` (or `200` on a repeat hand-off of the same patient) returns `praxisPatientId` and the created visit. From here, subscribe to `visit.status_changed` and `note.signed` to receive the first event once a Praxis provider claims and completes the visit.',
        },
        {
          kind: 'note',
          tone: 'info',
          text: 'Use the same `Idempotency-Key` for a retried request -- Praxis returns the original response with `Idempotent-Replayed: true` instead of processing it twice.',
        },
      ],
    },
    {
      id: 'authentication',
      title: 'Authentication and key rotation',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Every request to `/api/v1` and `/api/fhir/r4` (except the unauthenticated `GET /api/fhir/r4/metadata`) carries a Praxis API key:',
        },
        { kind: 'code', language: 'http', code: 'Authorization: Bearer prx_live_...' },
        {
          kind: 'paragraph',
          text: 'A key resolves to exactly one connection, and therefore one practice -- no request ever names a practice explicitly. Keys can be revoked instantly from the admin dashboard, and a connection can be paused (every call then returns `403 connection_paused` until resumed).',
        },
        {
          kind: 'paragraph',
          text: 'To rotate a key with zero downtime: issue a second key from the dashboard, switch your integration over to it, then revoke the old one. Multiple active keys per connection are supported for exactly this overlap window.',
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'A key is shown in full only once, at creation or rotation. Store it in a secrets manager -- Praxis stores only its SHA-256 hash and cannot show it to you again.',
        },
      ],
    },
    {
      id: 'signatures',
      title: 'Verifying webhook signatures',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Every webhook delivery includes `X-Praxis-Signature: t=<unix-seconds>,v1=<hex-hmac>`, an HMAC-SHA256 of `"<t>.<raw-request-body>"` keyed by your connection\'s webhook signing secret (`whsec_...`, shown once at connect time or rotation). Reject any delivery whose `t` is more than 5 minutes from the current time -- this is replay protection.',
        },
        {
          kind: 'code',
          language: 'javascript',
          code:
            "const crypto = require('crypto');\n\nfunction verifyPraxisSignature(rawBody, secret, header, toleranceSeconds = 300) {\n  const match = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(header || '');\n  if (!match) return false;\n  const [, tStr, signature] = match;\n  const t = Number(tStr);\n  if (Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false;\n\n  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');\n  const a = Buffer.from(expected);\n  const b = Buffer.from(signature);\n  return a.length === b.length && crypto.timingSafeEqual(a, b);\n}\n\n// Test your implementation against this fixed example before going live:\n// secret 'whsec_test_0123456789abcdef0123456789abcdef', t=1735689600,\n// body '{\"resourceType\":\"Bundle\",\"type\":\"collection\",\"entry\":[]}' ->\n// t=1735689600,v1=7d24d3d18fdb2d6edc8e528a1887aed5aef421d03dbb93ac97b426775a269549",
        },
        {
          kind: 'code',
          language: 'python',
          code:
            "import hashlib\nimport hmac\nimport re\nimport time\n\ndef verify_praxis_signature(raw_body: bytes, secret: str, header: str, tolerance_seconds: int = 300) -> bool:\n    match = re.match(r'^t=(\\d+),v1=([0-9a-f]{64})$', header or '')\n    if not match:\n        return False\n    t, signature = int(match.group(1)), match.group(2)\n    if abs(time.time() - t) > tolerance_seconds:\n        return False\n\n    expected = hmac.new(secret.encode(), f'{t}.'.encode() + raw_body, hashlib.sha256).hexdigest()\n    return hmac.compare_digest(expected, signature)\n\n# Same fixed example as the Node.js version above -- both must verify it as valid.",
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'Compute the signature over the exact raw request body bytes, before any JSON parsing -- re-serializing a parsed body can reorder keys or change whitespace and break the comparison.',
        },
      ],
    },
    {
      id: 'webhooks',
      title: 'Webhook events',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Subscribed per connection at connect time (editable later). Every event fires only for patients your connection handed off. The machine-readable payload shape for each event is in the "webhooks" section of the OpenAPI document above; this table is the conceptual summary. Text messaging has its own `message.outbound` event, which is not in this table and is not a FHIR bundle: see "Text messaging" below.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Event', 'Fires when', 'Primary resource'],
            rows: [
              ['visit.status_changed', 'A visit moves between queued/assigned/in_progress/completed/cancelled.', 'Encounter'],
              ['note.signed', 'A visit is completed via Confirm & Sign. A draft save never fires this.', 'DocumentReference'],
              ['script.created', 'A prescription is written.', 'MedicationRequest'],
              ['script.status_changed', "A script's status changes.", 'MedicationRequest'],
              ['script.shipment_updated', 'Shipping or tracking information updates.', 'MedicationRequest + Task'],
              ['lab_order.created', 'A lab order is created.', 'ServiceRequest'],
              ['lab_order.status_changed', "A lab order's status changes.", 'ServiceRequest'],
            ],
          },
        },
        {
          kind: 'paragraph',
          text: 'Delivery is at-least-once, not strictly ordered. A payload is a FHIR `Bundle` (`type: collection`); `entry[0]` is the primary resource, followed by related `Patient`/`Practitioner`/`Encounter` resources so you never need a follow-up call. Every resource carries `meta.versionId` and `meta.lastUpdated` -- discard a delivery that is older than one you already have for the same resource.',
        },
        {
          kind: 'note',
          tone: 'info',
          text: 'Missed or out-of-order delivery? Use the read-only FHIR API below to pull current state directly instead of waiting for a redelivery.',
        },
      ],
    },
    {
      id: 'messaging',
      title: 'Text messaging',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Praxis providers can text the patients you handed off. Praxis never sends the text itself: it hands each message to your EMR, which sends it from your own number and reports back through the API. Turn it on with the **Messaging** switch on your connection (Admin > EMR Connections). Until it is on, every messaging endpoint returns `403 messaging_disabled`. The switch is the subscription: you do not tick a separate event.',
        },
        {
          kind: 'paragraph',
          text: 'When a provider sends a message, Praxis delivers a `message.outbound` webhook. It uses the same signature and retry rules as every other event, with `X-Praxis-Event: message.outbound`, but the body is plain JSON, not a FHIR bundle:',
        },
        {
          kind: 'code',
          language: 'json',
          code:
            '{\n  "eventId": "9b2f1c0e-...",\n  "messageId": "4c6a77d2-...",\n  "externalPatientId": "your-emr-id-123",\n  "body": "Your labs are ready to review.",\n  "sentAt": "2026-10-07T16:04:59.000Z",\n  "provider": { "id": "c1a8...", "displayName": "Jordan Rivera, NP" }\n}',
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'Deduplicate on `eventId`. It stays the same across Praxis\'s automatic redeliveries of one event. A provider can also resend a message that failed: that arrives with a new `eventId` and a `messageId` you have already seen. Send it again; do not drop it as a duplicate.',
        },
        {
          kind: 'paragraph',
          text: 'Send the text, then report what happened:',
        },
        {
          kind: 'table',
          table: {
            headers: ['Endpoint', 'Use it to'],
            rows: [
              ['POST /api/v1/messages/{messageId}/status', 'Report `sent`, `delivered`, or `failed` (with an optional `reason`, up to 200 characters, which the provider sees).'],
              ['POST /api/v1/patients/{externalPatientId}/messages', 'Record a patient reply: `body`, plus optional `receivedAt` and `externalMessageId`.'],
              ['GET /api/v1/patients/{externalPatientId}/messages', 'Read the thread and the opt-out flag, for backfill or recovery.'],
              ['PUT /api/v1/patients/{externalPatientId}/messaging', 'Set `smsOptOut` to `true` or `false`.'],
            ],
          },
        },
        {
          kind: 'code',
          language: 'bash',
          code:
            'curl -X POST https://praxisnp.co/api/v1/patients/your-emr-id-123/messages \\\n  -H "Authorization: Bearer prx_live_..." \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: reply-8841" \\\n  -d \'{ "body": "Thanks, I will come in Friday.", "externalMessageId": "sms-8841" }\'',
        },
        {
          kind: 'paragraph',
          text: 'Status only moves forward: `queued`, then `sent`, then `delivered`. A late or repeated update is ignored and still returns `200` with the current status. `delivered` is final. A `failed` message can still become `sent` or `delivered` if you report it later, because your EMR knows what really happened. A reply is stored once per `externalMessageId`, whatever `Idempotency-Key` you use, and a new reply returns `201` while a repeat returns `200`.',
        },
        {
          kind: 'paragraph',
          text: 'Messages are limited to 1,600 characters, counted as Unicode code points, so an emoji counts as one. A longer reply returns `422 message_too_long`. A `receivedAt` more than 5 minutes in the future is clamped to now.',
        },
        {
          kind: 'note',
          tone: 'info',
          text: 'Opt-outs are your EMR\'s job: detect `STOP` in your own inbound handling and call `PUT .../messaging` with `{ "smsOptOut": true }`. While a patient is opted out, Praxis blocks providers from sending. Replies that still arrive are recorded.',
        },
        {
          kind: 'paragraph',
          text: 'If a message cannot be delivered to you, Praxis marks it `failed` and the provider sees a Retry button. That happens when your webhook keeps failing after the usual retries, and also when the connection is paused or Messaging is turned off while a message is still waiting. While paused, your calls return `403 connection_paused`. With Messaging off, they return `403 messaging_disabled`.',
        },
      ],
    },
    {
      id: 'patient-notes',
      title: 'Patient Notes',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Praxis providers can read a patient\'s previous notes from your EMR. This is an endpoint that you host and Praxis calls. Praxis reads it live when someone opens the patient or visit page, and does not store or log what you return. Reading writes nothing to your EMR. To also accept new notes from Praxis, see "Adding Patient Notes" below.',
        },
        {
          kind: 'paragraph',
          text: 'To turn it on, open your connection (Admin > EMR Connections, or Platform Admin > EMR Connections for CoFabri staff), choose **Edit Connection**, enter your base address in **Patient Notes URL**, then choose **Save Changes**. The field appears when you edit a connection, not while you first connect it. Leave it empty and Praxis shows no notes card. Medoura connections need no setting.',
        },
        {
          kind: 'paragraph',
          text: 'The address must use `https`, resolve only to public addresses (checked again on every request), and have no username, password, query string or fragment. Praxis adds the patient\'s `externalPatientId`, the one you sent at hand-off, percent-encoded as one path segment:',
        },
        {
          kind: 'code',
          language: 'http',
          code:
            'GET /praxis/patient-notes/your-emr-id-123 HTTP/1.1\nHost: emr.example.com\nAccept: application/json\nX-Praxis-Signature: t=1735689600,v1=61959c662367da31926b94d748460ec6a55e3b02d09c5b5808991a9b35a02905',
        },
        {
          kind: 'paragraph',
          text: 'Check the signature before you read anything. It uses your connection\'s webhook signing secret and the same header format and 5-minute window as webhooks, but a GET has no body: the signed string is `"<t>.<url pathname>"`. Pass the pathname where the examples under "Verifying webhook signatures" take the raw body, for example `verifyPraxisSignature(pathname, secret, header)` in Node, or `verify_praxis_signature(pathname.encode(), secret, header)` in Python. Use the whole path exactly as it arrives, still percent-encoded and including any prefix from your Patient Notes URL, without the host. Many frameworks decode the path or strip a mount prefix, so read the raw request path. The request above is a valid fixed example for the secret `whsec_test_0123456789abcdef0123456789abcdef` (it is outside the 5-minute window now, so relax that check when testing with it). Answer `401` if verification fails.',
        },
        {
          kind: 'paragraph',
          text: 'Answer `200` with a `notes` array. An empty array means the patient has no notes.',
        },
        {
          kind: 'code',
          language: 'json',
          code:
            '{\n  "notes": [\n    {\n      "id": "note-001",\n      "author": "Jordan Rivera",\n      "writtenAt": "2026-03-14T09:30:00-07:00",\n      "body": "Example note text."\n    }\n  ]\n}',
        },
        {
          kind: 'table',
          table: {
            headers: ['Field', 'Type', 'Meaning'],
            rows: [
              ['id', 'string', 'Your identifier for the note.'],
              ['author', 'string or null', 'The name shown with the note. With null, Praxis shows "Unknown Author".'],
              ['writtenAt', 'string', 'When the note was written, in ISO 8601 (fractional seconds are fine). Send an offset or `Z`: a time without an offset, or a date alone, is read as UTC.'],
              ['body', 'string', 'Plain text. Praxis never renders it as HTML or links.'],
            ],
          },
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'One note with a missing or wrongly typed `id`, `body` or `writtenAt`, or a wrongly typed `author`, makes Praxis reject the whole response.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Your answer', 'When to send it', 'What the provider sees'],
            rows: [
              ['200', 'The patient\'s notes, or an empty array.', 'The notes newest first, or "No Previous Notes".'],
              ['403', 'The patient is no longer in Praxis care, so their notes are not shared. Send the JSON body `{"error":"not_shared"}` and no notes. Any other 403 is treated like "Anything else" below.', '"Notes Not Shared for This Patient", with no Retry.'],
              ['404', 'You do not know this patient, or they belong to another account.', '"Couldn\'t Load Notes", with Retry.'],
              ['Anything else', 'Including `401`, `5xx`, a `403` without that body, and redirects.', '"Couldn\'t Load Notes", with Retry.'],
            ],
          },
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'Your endpoint decides what is shared. Only return notes for a patient who belongs to the account that owns the signing secret and who is in Praxis care now; otherwise answer `404` or `403` as above. Pausing the connection in Praxis does not stop these reads (it does stop new notes being sent). To stop them, clear the Patient Notes URL or refuse the request on your side.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Limit', 'What happens'],
            rows: [
              ['5 seconds', 'The whole response, body included, must arrive in this time.'],
              ['No retries, no redirects', 'Praxis makes one request. A person can choose Retry to make another.'],
              ['1 MB (1,048,576 bytes)', 'A larger response is rejected whole. Send it uncompressed.'],
              ['500 notes', 'Praxis keeps the newest 500 and shows "Showing the Newest 500".'],
              ['20,000 characters per body', 'A longer body is cut and marked "Note Shortened".'],
            ],
          },
        },
        {
          kind: 'paragraph',
          text: 'Praxis sorts the notes itself, so you can send them in any order. It never requests an `externalPatientId` of `.` or `..`.',
        },
      ],
    },
    {
      id: 'adding-patient-notes',
      title: 'Adding Patient Notes',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Praxis can also send a new note to your EMR, to the same address it reads from. The note is saved in your EMR: Praxis does not store or log its text. Praxis cannot edit or delete a note, so a correction arrives as a new note.',
        },
        {
          kind: 'paragraph',
          text: 'It is off by default. To turn it on, open your connection (Admin > EMR Connections, or Platform Admin > EMR Connections for CoFabri staff), choose **Edit Connection**, make sure **Patient Notes URL** is filled in, tick **Accepts New Notes**, then choose **Save Changes**. Without a Patient Notes URL, nothing is sent. Medoura connections need no setting. While a connection is paused, Praxis sends no new notes to it and shows "Adding Notes Is Paused for This EMR".',
        },
        {
          kind: 'paragraph',
          text: 'Only active Praxis users who are NPs or clinical support staff (including someone given clinical support access on top of another role), and who can open that patient, can add a note. View-only sessions cannot. Praxis takes the author name and role from its own record of the signed-in user, not from anything the user types.',
        },
        {
          kind: 'paragraph',
          text: 'Praxis sends a `POST` to your Patient Notes URL plus the percent-encoded `externalPatientId`, with a JSON body:',
        },
        {
          kind: 'code',
          language: 'http',
          code:
            'POST /praxis/patient-notes/your-emr-id-123 HTTP/1.1\nHost: emr.example.com\nAccept: application/json\nContent-Type: application/json\nContent-Length: 142\nX-Praxis-Signature: t=1735689600,v1=255513e5b12acfe4263485d21035a286a8115bdf31d9f8ea25ce25d337d0dc82\n\n{"noteId":"3f2b9c4e-8a1d-4e6f-9b2a-7c5d1e0f4a68","author":"Jordan Rivera","authorRole":"np","body":"Called the patient. Follow up next week."}',
        },
        {
          kind: 'table',
          table: {
            headers: ['Field', 'Type', 'Meaning and Limits'],
            rows: [
              ['noteId', 'string', 'A UUID in lowercase that identifies this note. Store it with the note.'],
              ['author', 'string', 'The name of the Praxis user who wrote the note. Treat it as plain text.'],
              ['authorRole', 'string', '`np` or `clinical_support`.'],
              ['body', 'string', 'Plain text, 1 to 5,000 characters. Praxis trims leading and trailing white space, turns `\\r\\n` line breaks into `\\n` and never sends a NUL character. Length is counted in UTF-16 code units, so most emoji count as two.'],
            ],
          },
        },
        {
          kind: 'paragraph',
          text: 'Check the signature before you parse the body. The header, secret and 5-minute window are the same as for reads, but the signed string also covers the body: the timestamp, a dot, the URL pathname, one newline character, then the raw request body, that is `"<t>.<url pathname>\\n<raw body>"`. The verification functions under "Verifying webhook signatures" work if you pass the pathname, newline and body as the raw body:',
        },
        {
          kind: 'code',
          language: 'javascript',
          code:
            "// rawBody is the request body as a UTF-8 string, before any JSON parsing.\nconst valid = verifyPraxisSignature(`${pathname}\\n${rawBody}`, secret, header);",
        },
        {
          kind: 'code',
          language: 'python',
          code:
            "# raw_body is the request body as bytes, before any JSON parsing.\nvalid = verify_praxis_signature(pathname.encode() + b'\\n' + raw_body, secret, header)",
        },
        {
          kind: 'paragraph',
          text: 'As with reads, use the whole pathname exactly as it arrives, still percent-encoded, without the host. The request above is a valid fixed example for the secret `whsec_test_0123456789abcdef0123456789abcdef`; its body is one line with no trailing newline (it is outside the 5-minute window now, so relax that check when testing with it). Answer `401` if verification fails.',
        },
        {
          kind: 'paragraph',
          text: 'When you save the note, answer `201`. If you already saved this `noteId` with the same content, answer `200` and do not create a second note. Both carry the same shape:',
        },
        {
          kind: 'code',
          language: 'json',
          code:
            '{\n  "note": {\n    "id": "3f2b9c4e-8a1d-4e6f-9b2a-7c5d1e0f4a68",\n    "author": "Jordan Rivera",\n    "writtenAt": "2026-03-14T16:30:00Z",\n    "body": "Called the patient. Follow up next week."\n  }\n}',
        },
        {
          kind: 'table',
          table: {
            headers: ['Field', 'Type', 'Meaning'],
            rows: [
              ['id', 'string', 'Must be exactly the `noteId` Praxis sent, in lowercase. If it differs, Praxis does not treat the note as saved.'],
              ['author', 'string or null', 'The name shown with the note.'],
              ['writtenAt', 'string', 'When you saved the note, in ISO 8601, read the same way as for reads.'],
              ['body', 'string', 'The note text, as plain text.'],
            ],
          },
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'Make `noteId` unique in your database, so that two attempts arriving at the same time cannot create two notes. If the `noteId` already belongs to something else (another patient, or a different `author`, `authorRole` or `body`), answer `409` and change nothing. Return the saved note from your `GET` too, with the same `id`.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Your Answer', 'When to Send It', 'What Praxis Does'],
            rows: [
              ['201', 'The note is now saved.', 'Treats it as saved.'],
              ['200', 'This `noteId` was already saved with this content.', 'Treats it as saved.'],
              ['403', 'The patient is no longer in Praxis care. Send the JSON body `{"error":"not_shared"}` and save nothing. Any other 403 is treated like "Anything else" below.', 'Reports that the patient\'s notes are not shared.'],
              ['404', 'You do not know this patient, they belong to another account, or note sharing is off on your side.', 'Reports that your EMR does not know the patient.'],
              ['409', 'The `noteId` was already used for something else.', 'Reports a conflict.'],
              ['Anything else', 'Including `400`, `401`, `429`, `5xx`, other `2xx` codes, a `403` without that body, and redirects. A `200` or `201` without a valid `note` for this `noteId` counts here too.', 'Treats the save as failed or unknown.'],
            ],
          },
        },
        {
          kind: 'paragraph',
          text: 'When a save does not succeed, the user keeps their text and can choose Retry. A failed or timed-out attempt does not prove that nothing was saved, so the same `noteId` may arrive again: this is why it must be safe to receive twice.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Limit', 'What Happens'],
            rows: [
              ['5 seconds', 'The whole exchange, your response body included, must finish in this time.'],
              ['No automatic retries', 'Praxis makes one request per attempt. A person can retry with the same `noteId`.'],
              ['No redirects', 'Praxis does not follow a redirect from your EMR. Put the final address in Patient Notes URL.'],
              ['1 MB (1,048,576 bytes)', 'A larger response is rejected, and the note is not treated as saved. Send it uncompressed.'],
            ],
          },
        },
        {
          kind: 'note',
          tone: 'warning',
          text: 'Your endpoint decides what is accepted. Only save a note for a patient who belongs to the account that owns the signing secret and who is in Praxis care now. The address rules for reads (`https`, public addresses only, no username, password, query string or fragment) apply to writes too.',
        },
      ],
    },
    {
      id: 'fhir-mapping',
      title: 'FHIR mapping and identifier systems',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Every `Patient` carries an identifier so you can match it back to your own record:',
        },
        {
          kind: 'code',
          language: 'json',
          code: '{ "system": "urn:cofabri:praxis:external-patient-id", "value": "<the externalPatientId you sent>" }',
        },
        {
          kind: 'table',
          table: {
            headers: ['Praxis concept', 'FHIR resource', 'Status mapping'],
            rows: [
              ['Visit', 'Encounter', 'queued/assigned -> planned, in_progress -> in-progress, completed -> finished, cancelled -> cancelled'],
              ['Signed SOAP note', 'DocumentReference', 'status: current, docStatus: final. Inline text/plain, base64, labelled S/O/A/P sections. Unsigned (draft) notes have no FHIR representation.'],
              ['Prescription', 'MedicationRequest', 'pending/processing/verified/ready -> active, on_hold_pending_pa/awaiting_payment -> on-hold, completed -> completed, cancelled -> cancelled, rejected -> cancelled (statusReason: rejected). The raw Praxis status always survives in extension `urn:cofabri:praxis:script-status`.'],
              ['Shipment update', 'Task (linked to the MedicationRequest)', 'Carries tracking details alongside the MedicationRequest.'],
              ['Lab order', 'ServiceRequest', 'ordered -> active (see the generated spec for the complete set in use).'],
              ['Prescriber', 'Practitioner', 'Name plus NPI, when on file.'],
            ],
          },
        },
      ],
    },
    {
      id: 'errors-and-limits',
      title: 'Errors, rate limits, retries, idempotency',
      blocks: [
        {
          kind: 'paragraph',
          text: '/api/v1 errors are always `{ "error": { "code", "message", "details"? } }`; /api/fhir/r4 errors are always a FHIR `OperationOutcome`. Branch on `code` (or `issue[].code`), never on the message text -- see the generated schemas above for the full enum of each.',
        },
        {
          kind: 'table',
          table: {
            headers: ['Status', '/api/v1 code', '/api/fhir/r4 issue code'],
            rows: [
              ['401', 'invalid_api_key', 'security'],
              ['403', 'connection_paused / messaging_disabled', 'forbidden'],
              ['404', 'not_found', 'not-found'],
              ['409', 'conflict', '--'],
              ['413', 'payload_too_large', '--'],
              ['422', 'validation_failed / idempotency_key_reuse / message_too_long', 'invalid'],
              ['429', 'rate_limited', 'throttled'],
            ],
          },
        },
        {
          kind: 'paragraph',
          text: 'Rate limit: 120 requests per 60 seconds per API key, shared across /api/v1 and /api/fhir/r4 (same key). A `429` includes `Retry-After` in seconds.',
        },
        {
          kind: 'paragraph',
          text: 'A webhook delivery retries on any non-2xx response or timeout, with backoff of 1m, 5m, 30m, 2h, 6h, then 24h (7 attempts total) before being marked failed. After 3 consecutive failed *events* (not failed attempts of one event), the connection auto-pauses and stops attempting further deliveries. There is currently no email or push notification when this happens -- check the connection\'s delivery log in the admin dashboard, which also has a Redeliver action to retry a specific failed event by hand. Use `Idempotency-Key` on `POST /api/v1/patients` to make retries of your own requests safe.',
        },
      ],
    },
    {
      id: 'versioning',
      title: 'Versioning policy',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Within `v1`, changes are additive only: new optional request fields, new response fields, new event types, new error codes. A breaking change ships as `/v2` -- your integration keeps working on `/v1` indefinitely once you\'re on it. `/api/fhir/r4` follows the same policy relative to the fixed FHIR R4 resource shapes it already implements.',
        },
      ],
    },
  ],
};
