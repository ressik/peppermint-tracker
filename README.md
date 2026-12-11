# Peppermint Tracker

Next.js hosts the gallery, journey, leaderboard, rules and chat. The app uses the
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

## Local development

Use Node 22, Java 21 and a current Firebase CLI. From the project root run

```sh
npm ci
npm ci --prefix functions
firebase emulators:start --project demo-peppermint --only auth,firestore,storage
```

In another terminal run

```sh
NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev
```

This directs Authentication, Firestore and Storage to local ports 9099, 8180
and 9199. It skips push registration. Map tiles and address lookup still use
external services. Test with fictional data. Without the flag the web app
connects to the real project, including from preview deployments.

Run `npm run lint`, `npm run build` and `node --test functions/notifications.test.js`.
The notification tests mock the Admin SDK. For a smoke test, use two browser
profiles. Upload a photo, confirm its thumbnail and full view, add a comment
and reply, toggle a reaction, and verify a chat message arrives in the other
profile. Verify that a steal appears on the map and leaderboard.

## Before switching traffic

1. Verify Anonymous sign-in, the default Firestore database and the bucket
   `peppermintpals.firebasestorage.app`. Verify billing, set budget alerts and
   check the Functions region for the database. Alerts do not cap charges.
2. Review Firestore and Storage rules against any rules already deployed.
   Publishing replaces the active rules for those services. These files deny
   access outside the specified season. Merge policies first if the project
   contains other apps. Anonymous sign-in lets any visitor join. Participants
   can read photos, addresses, coordinates and chat. Shared download URLs can
   grant access to the corresponding images. For a private game add membership
   checks before collecting addresses. Consider App Check and rate limits.
3. With an authorized Firebase CLI account run

   ```sh
   firebase login
   firebase deploy --project peppermintpals --only firestore:rules,storage,functions:peppermint
   ```

4. Confirm rules reject unauthenticated access, token reads and cross-user
   deletes. Verify real photo upload and push delivery on two consenting
   devices before promoting the Vercel branch. Photo and chat events notify
   other registered devices. Do not test with real neighbors subscribed.
5. After cutover retire unused Supabase settings in Vercel and cloud tasks
   once rollback is no longer needed. Existing history stays in Supabase.
