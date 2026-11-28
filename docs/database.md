# Persistence

There is no database. Nothing is sent to an account server.

## What is stored

| Key | Where | Contents |
| --- | --- | --- |
| `vv-ui-lang` | localStorage | Interface language code |
| `vv-banks` | sessionStorage | Selected bank ids and banks the person added |
| `vv-history` | localStorage | Up to 30 scrubbed sessions |

A history row has id, times, bank ids and names, service, amount, spoken-language label, status (`in_progress` or `pdf_ready`), a scrubbed transcript, holder name, branch, skipped fields, masks, and the form date.

## What is not stored

- Microphone audio
- Full account numbers
- Full passbook numbers
- Full PAN
- PIN, OTP, password, CVV

Those values can exist in React state while the form is open. Refresh drops them. History keeps a mask such as `••••9012`. Continuing an old form asks for the account number and PAN again.

Transcripts run through the same scrub before they are written: long digit strings and PAN-shaped tokens are masked.

## Deletion

Each history row can be deleted. Clear all removes `vv-history`.

## Later

A server database is not required for this demo. If forms ever need to move between phones, store the same scrubbed row on a server and keep raw audio and full identifiers out of it. Speech vendors used by the browser are outside this app; the history screen says so.
