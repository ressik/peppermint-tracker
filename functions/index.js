import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

initializeApp();
const season = 'seasons/2026';

function notify(collection, title, body, path) {
  return onDocumentCreated(
    {
      document: season + '/' + collection + '/{id}',
      maxInstances: 2,
    },
    async (event) => {
      if (!event.data || process.env.FUNCTIONS_EMULATOR === 'true') return;
      const devices = await getFirestore()
        .collection(season + '/devices')
        .get();
      const recipients = new Map();
      for (const device of devices.docs) {
        if (device.id !== event.data.get('uid')) recipients.set(device.get('token'), device);
      }
      // Keep names, addresses and chat text off lock screens.
      const data = { title, body, path, eventId: event.id };
      const tokens = [...recipients.keys()];
      for (let start = 0; start < tokens.length; start += 500) {
        const batch = tokens.slice(start, start + 500);
        const result = await getMessaging().sendEachForMulticast({ tokens: batch, data });
        await Promise.all(
          result.responses.map(async (response, index) => {
            if (response.success) return;
            const code = response.error?.code;
            if (
              code === 'messaging/registration-token-not-registered' ||
              code === 'messaging/invalid-registration-token'
            ) {
              const device = recipients.get(batch[index]);
              await device.ref.delete({ lastUpdateTime: device.updateTime });
            } else {
              console.warn('FCM delivery failed', code);
            }
          }),
        );
      }
    },
  );
}

export const newPeppermintPhoto = notify(
  'photos',
  'Peppermint Tracker',
  'A new sighting was shared!',
  '/',
);
export const newPeppermintMessage = notify(
  'messages',
  'Peppermint Chat',
  'There’s a new message in the chat.',
  '/chat',
);
