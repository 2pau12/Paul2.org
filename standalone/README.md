# Thaleon standalone preview

The public page on thaleon.paul2.org uses the Paul2 email/password login and supports email MFA. Only the verified, unbanned paul2 account with the mod flag can use the standalone question route. Messenger keeps its own route and both share the existing question limits. There is no Google sign-in in this preview.

The app stores the Paul2 login token in local storage on this origin and validates it through auth-refresh on reload. Passwords and email codes are never persisted by the app. Sign out on shared devices. Chat history stays in the browser per account, up to 40 conversations of 100 messages each. Sign-out hides the history. Use Delete all chats before signing out to remove it on a shared device.

Edit page.html.in, then rebuild from the repository root with a different temporary output path.

    python3 standalone/build.py p2server.tgz p2server-next.tgz
    tar xOzf p2server-next.tgz setup.sh | bash -n
    tar xOzf p2server-next.tgz pb_hooks/p2_ai.pb.js | node --check
    mv p2server-next.tgz p2server.tgz

After deployment and p2update, check both Messenger and the standalone page. Test owner login, a calculation, chat history and sign-out. Verify a non-owner cannot use the preview. The installer validates the Caddy configuration before replacing it.

## Install Thaleon

Choose Install Thaleon from the chat history panel. Use the browser install prompt or the share menu on iOS. The standalone app needs a connection. It has no offline copy of private messages beyond existing local history. The installer writes the manifest, service worker and PNGs alongside the page. App icons derive from the existing Thaleon SVG. Rebuild icons with python3 standalone/icons.py on a machine with PyGObject, librsvg and GdkPixbuf.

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
### Worksheet review

Both interfaces use messenger-src/src/study.js. Run ollama pull qwen3-vl:4b on the PC and install poppler-utils on the server (included in setup). The paperclip attaches a file directly to the message box. The whole document is submitted on send. The server processes every PDF page or text segment in order and the composer shows progress. The full file stays in memory during processing, with a three-minute timeout between parts. Keep the chat open until completion. The optional handwriting key can be selected before attaching a PDF or image. Remove the attachment with × when done. Only the conversation is saved to chat history.
 
Paul2 Messenger organises its own Thaleon conversations per account in browser storage. The former single chat remains the first thread. Each message can include up to six recent turns and eight relevant earlier user messages from the same chat. Sent attachment copies live in IndexedDB with a small-file localStorage fallback. Selecting × detaches a file. Use the thread’s Files control to select or delete it. Clearing a chat deletes its files. Clearing site data also deletes local history. This does not sync files between devices.
