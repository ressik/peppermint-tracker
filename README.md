# Peppermint Tracker

Next.js hosts the gallery, timeline, leaderboard and rules. The app uses the
existing Firebase web project `peppermintpals` and starts with an empty
`seasons/2026` namespace. No Supabase import or deletion is needed.

## Configuration

The Firebase web configuration is public. Find it in Firebase Console under
Project settings → General → Your apps. Keep the web app settings in
`src/lib/firebase.ts` and `public/firebase-messaging-sw.js` in sync. The public
Web Push key in the former comes from Project settings → Cloud Messaging.
No new production environment variables are needed on Vercel. Leave
`NEXT_PUBLIC_FIREBASE_EMULATORS` unset there. Cloud Functions uses its runtime
service account. Never put private keys or service account JSON in the client.

## Private moderation

Tap the homepage moon ten times with less than 2.5 seconds between taps.
Enter the password and open a sighting. Choose **Edit post** to change or
clear the caption, adjust the post type or correct the address, then choose
**Save changes**. Caption-only edits preserve the location and post time.
You can also delete the post or individual comments. Confirm each deletion. Replies survive individual comment deletions.
Post deletion queues cleanup of the pictures, comments and reactions. External
videos and copies already downloaded or cached are outside the app's control.

The password is the only proof of ownership. Keep it private. Before deploying
the functions, set a unique, randomly generated password of at least 16
characters at the secure CLI prompt.

```sh
firebase functions:secrets:set MODERATION_PASSWORD --project peppermintpals
```

Deploy the rules and functions together as described below, then deploy the
web app. Enable the Storage rules permission to read Firestore when prompted.
The rules use it to protect published files and prevent reuse of deleted IDs.
To rotate the password, repeat the secret command and redeploy the functions.

Only the most recent unlock is valid. The server checks a random session token,
the browser's anonymous Firebase identity and a five-minute deadline on each
edit or deletion. The tab keeps the token in memory. Refreshing clears it. Use **Lock
admin** to revoke it immediately. Five consecutive failed attempts less than
a minute apart pause unlocks for one minute across all devices.

## Local development

Use Node 22, Java 21 and a current Firebase CLI. Put a disposable test password
in `functions/.secret.local` as `MODERATION_PASSWORD=your-test-password`.
From the project root run

```sh
npm ci
npm ci --prefix functions
firebase emulators:start --project demo-peppermint --only auth,firestore,storage,functions
```

In another terminal run

```sh
NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev
```

This directs Authentication, Firestore and Storage to local ports 9099, 8180
and 9199. It skips push registration. Map tiles and address lookup still use
external services. Test with fictional data. Without the flag the web app
connects to the real project, including from preview deployments.

Run `npm run lint`, `npm run build` and `node --test functions/*.test.js`.
The function tests mock the Admin SDK. For a smoke test, use two browser
profiles. Upload a photo, confirm its thumbnail and full view, add a comment
and reply, toggle a reaction, and verify the comment appears in the other
profile. Verify that a steal appears on the map and leaderboard.

## Before switching traffic

1. Verify Anonymous sign-in, the default Firestore database and the bucket
   `peppermintpals.firebasestorage.app`. Verify billing, set budget alerts and
   check the Functions region for the database. Alerts do not cap charges.
2. Review Firestore and Storage rules against any rules already deployed.
   Publishing replaces the active rules for those services. These files deny
   access outside the specified season. Merge policies first if the project
   contains other apps. Anonymous sign-in lets any visitor join. Participants
   can read photos, addresses, coordinates and comments. Shared download URLs can
   grant access to the corresponding images. For a private game add membership
   checks before collecting addresses. Consider App Check and rate limits.
3. With an authorized Firebase CLI account run

   ```sh
   firebase login
   firebase deploy --project peppermintpals --only firestore:rules,storage,functions:peppermint
   ```

4. Confirm rules reject unauthenticated access, token reads and cross-user
   deletes. Verify real photo upload and push delivery on two consenting
   devices before promoting the Vercel branch. New sightings notify
   other registered devices. Do not test with real neighbors subscribed.
5. After cutover retire unused Supabase settings in Vercel and cloud tasks
   once rollback is no longer needed. Existing history stays in Supabase.

## Christmas QR gift tags

Tap the left house in the homepage winter scene ten times to open `/qrgifts`.
A pause longer than 2.5 seconds resets the count.

The workshop at `/qrgifts/admin` uses verified Google sign-in for approved
parent emails. In Firebase Authentication, enable **Google**, choose a project
support email, and confirm that `peppermintpals.com` is an authorized domain.
Gallery moderation still uses the `MODERATION_PASSWORD` secret.

Deploy the updated web app first. Its password screen continues to work with
the previous gift function. Set `QR_GIFT_PARENT_EMAILS` to the comma-separated
parent Google addresses in `functions/.env.peppermintpals` or enter them when
prompted by the Firebase CLI. Then deploy the updated function and reload the
workshop to use **Continue with Google**. Keep direct browser access to the
gift records blocked by Firestore rules.

```sh
firebase deploy --only functions:peppermint:qrGifts --project peppermintpals
```

Parents share the existing list of up to 500 gifts and can keep using previously
printed tags. Google sign-in is remembered in the browser. Sign out before
handing a device to a child. Choose **Unlock all** to reveal names
and **Lock all** to hide them on subsequent scans. This setting applies to
new gifts too and stays in effect until a parent changes it. Existing scheduled
tags with no manual unlock flag stay locked. Lock all tags before adding next year's gifts.
Anyone with a tag link can see its recipient after unlock. Use first names.
Locking again cannot retract names already seen.

On Android, tap the share icon on a gift and choose a printer app that
accepts PNG images. If sharing is unavailable or your app (such as Labelnize)
is missing from the share menu, tap the download icon and import the
square PNG as an image in the app. Keep its white border intact. The image
contains only the QR code and tag number. Test one print with a phone camera
before printing the rest.

For browser printing, print one test tag on 2 × 2 inch stock at actual size with browser headers
and footers off. Stickers always point to `https://peppermintpals.com/qrgifts?code=…`,
including those printed from development builds. Check the tag number
against the list before attaching it. Editing preserves the sticker and
deleting permanently disables it.

For local testing use the existing emulator setup with test parent emails in
`QR_GIFT_PARENT_EMAILS` in `functions/.env.local`. Replace the production origin
in the generated link with the local origin when testing. Run the server
tests with `node --test functions/*.test.js`.
