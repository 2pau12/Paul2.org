# What App Store Connect asks

The texts for the store page are in `texts.json` (six languages: name and subtitle up to 30 characters, keywords up to 100, promo up to 170, description up to 4000).

**Addresses**: support `https://nefima.com/#/support`, website `https://nefima.com`, privacy policy `https://nefima.com/#/privacy`. All three open without an account.

**Category**: Social Networking, second News.

**Price and countries**: free, no purchases. Not in mainland China (apps there may not use CallKit). France only with the French encryption form.

## App privacy

The same list as in `PrivacyInfo.xcprivacy`; change both together. Nothing is used for tracking.

| Data | Linked to the person | What for |
|---|---|---|
| Name, email address | yes | the app itself |
| User ID, device ID (the address for calls and alerts) | yes | the app itself |
| Photos or videos (profile picture, reported ones) | yes | the app itself |
| Other user content (Thaleon chats, reported messages, who called whom and when for 30 days) | yes | the app itself |
| Customer support | yes | the app itself |
| Product interaction (which screens are opened, no account and no cookies) | no | analytics |

End-to-end encrypted messages, photos and calls are not in the list, because nobody but the people in the chat can read them.

## Age rating

Nefima is for 13 and up. Messaging and chat: yes. User-generated content: yes. Web access without limits: no (links open in a Safari window). Advertising: no. Gambling, contests, purchases: no. Realistic violence, medical topics, alcohol and drugs: sometimes, in the news.

## Encryption

Yes, the app uses encryption that isn't Apple's own: WebRTC (DTLS-SRTP) for calls, and ECDH P-256 with AES-GCM for messages. Only standard, published methods.

## Notes for the reviewers

- Two test accounts that are friends, so they can chat and call each other.
- Calls: with VoIP pushes and CallKit, that is why the app has the background modes "voip" and "audio". A browser on nefima.com can be the other side.
- User-generated content: reporting and blocking are on every message and profile, moderators check reports, the rules are at `https://nefima.com/#/rules`, contact is on the support page.
- News: headlines and short texts from the publishers' own feeds, always with their name and a link to the article.
- An account can be deleted in Settings, under the profile.
- Log in with Apple is next to Log in with Google.
