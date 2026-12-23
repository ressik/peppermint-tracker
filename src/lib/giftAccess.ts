export type GiftAccess = { unlocked?: boolean; unlockAt?: number | null };

export function accessCommand(access: GiftAccess, action: 'lock' | 'unlock') {
  // Older qrGifts versions accept only a schedule. Null cancels it and 1 is
  // already in the past on the server regardless of the parent's device clock.
  if (typeof access.unlocked !== 'boolean' && access.unlockAt !== undefined)
    return { action: 'schedule', unlockAt: action === 'lock' ? null : 1 };
  return { action };
}

export async function readAccess(access: GiftAccess, scan: () => Promise<string>) {
  if (typeof access.unlocked === 'boolean') return access.unlocked;
  if (access.unlockAt === null) return false;
  if (access.unlockAt === 1) return true;
  // Check an existing schedule against the same server decision a child sees.
  if (typeof access.unlockAt === 'number') {
    const status = await scan();
    if (status === 'open') return true;
    if (status === 'locked') return false;
  }
  return undefined;
}
