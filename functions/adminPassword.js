import { defineSecret } from 'firebase-functions/params';

export const adminPassword = defineSecret('MODERATION_PASSWORD');
