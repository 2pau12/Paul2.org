# Thaleon

The public page on thaleon.paul2.org uses the Paul2 email/password login and supports email MFA. Verified, active users share one text conversation between the standalone app and Messenger. Both routes share the existing question limits.

The app validates its locally saved Paul2 login through auth-refresh on reload. Passwords and email codes are never persisted by the app. A local message cache and pending operations are scoped by account. Sign out on shared devices.

Edit page.html.in, then rebuild from the repository root with a different temporary output path.

    python3 standalone/build.py p2server.tgz p2server-next.tgz
    tar xOzf p2server-next.tgz setup.sh | bash -n
    tar xOzf p2server-next.tgz pb_hooks/p2_ai.pb.js | node --check
    mv p2server-next.tgz p2server.tgz

After p2update, verify text replies on both sites, sign-out, device sync, account isolation and calendar refresh.

## Install Thaleon

Choose Install Thaleon from the top-left menu. Use the browser install prompt or the share menu on iOS.

## Accounts and voice

Registration opens Paul2's existing signup page. Verified users can sign in and see their Paul2 profile photo, but the standalone question and dictation routes check admin status and username on the server. Dictation records for up to 55 seconds. During recording the Paul2 Whisper service receives short audio segments for draft text. Stop for a full transcription that replaces the preview. Discard restores the original text and cancels future segments. Check the returned text before sending.

## Forecasts

The server downloads the GeoNames cities500 dataset once and builds a local SQLite city and time zone index. The first update needs extra disk space and time. Forecasts use MET Norway Locationforecast compact, cached by coordinates, with conditional requests, a shared throttle and local time conversion. Results are rounded forecasts for selected hours, not observations. Place names and coverage depend on the GeoNames index. No commercial API key is required. Review the providers’ terms before scaling.

- [MET Norway](https://api.met.no/doc/TermsOfService)
- [GeoNames](https://www.geonames.org/export/)
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Run the local tests with PYTHONPATH set to the extracted server ai directory and invoke python3 standalone/test_ai.py. They use fixture forecasts and a small sample city database.

## Language and chat display

The interface setting controls menus and labels. Answers use the current question's language cues, recent user turns for ambiguous follow-ups, and the interface locale as fallback. Standalone voice input asks the multilingual Whisper model to detect speech automatically. Messenger retains its existing explicit dictation locale. Short clips can be misidentified.

Tap the profile to reveal the separate sign-out action. Ask for explanations in the conversation. Returned HTTPS links are stored with new messages. Messages saved by older builds may lack the URL, so ask again to get a new link.

## Sync

Both clients build with messenger-src/src/assistant-sync.js. The server stores encrypted assistant records and derives a per-account key using pb/thaleon.key. Preserve that file across upgrades and restores. This is server-managed encryption. Private Messenger conversations and calendars continue to use separate linked-device encryption.

The first visit imports existing local conversation text. Older standalone messages lack dates, so their order is retained with approximate timestamps. No attachment bytes are migrated. Clear the chat from Messenger to remove known messages from the shared log. Old browser data remains on its original device.

Smartschool uses one encrypted calendar record per account. Disconnecting leaves an encrypted empty preference to prevent older devices from reconnecting it automatically.
