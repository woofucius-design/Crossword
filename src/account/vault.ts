interface Store {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

/** A phone's secure storage may refuse a value over 2048 bytes, and a session is longer. */
const PIECE = 900;

/**
 * Keeps a session in the phone's secure storage, in pieces. Ordinary storage only holds where
 * they are. That part goes when the app is deleted, while an iPhone keeps secrets even then: so
 * whoever installs the app again starts logged out, and the next login writes over the rest.
 */
export function vault(plain: Store, secret: Store): Store {
  const read = async (key: string) => {
    const [side, count] = ((await plain.getItem(key)) ?? '').split(':');
    return { side, count: Number(count) || 0 };
  };
  const drop = async (key: string, { side, count }: { side: string; count: number }) => {
    for (let i = 0; i < count; i++) await secret.removeItem(`${key}.${side}.${i}`).catch(() => {});
  };
  return {
    async getItem(key) {
      const { side, count } = await read(key);
      if (!count) return null;
      const pieces = await Promise.all(Array.from({ length: count }, (_, i) => secret.getItem(`${key}.${side}.${i}`)));
      // Gone on a new phone that was set up from a backup.
      return pieces.every((p) => p !== null) ? pieces.join('') : null;
    },
    async setItem(key, value) {
      // Next to the old one, so that stopping halfway leaves that in place.
      const before = await read(key);
      const side = before.side === 'a' ? 'b' : 'a';
      const count = Math.ceil(value.length / PIECE);
      for (let i = 0; i < count; i++) await secret.setItem(`${key}.${side}.${i}`, value.slice(i * PIECE, (i + 1) * PIECE));
      await plain.setItem(key, `${side}:${count}`);
      await drop(key, before);
    },
    async removeItem(key) {
      const before = await read(key);
      await plain.removeItem(key);
      await drop(key, before);
    },
  };
}
