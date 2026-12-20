import crypto from 'node:crypto';
import zlib from 'node:zlib';

export interface StoreLineCredentials {
  channelId?: string;
  channelSecret?: string;
  channelAccessToken?: string;
  liffId?: string;
  managerLineUserId?: string;
  preBindRichMenuId?: string;
  postBindRichMenuId?: string;
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/**
 * Resolves a usable LINE Messaging API Channel Access Token for a specific store
 * (falling back to global environment variables when store credentials are blank).
 */
export async function getLineAccessToken(
  creds?: StoreLineCredentials
): Promise<string | null> {
  const staticToken =
    creds?.channelAccessToken?.trim() || process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  if (staticToken) return staticToken;

  const channelId = creds?.channelId?.trim() || process.env.LINE_CHANNEL_ID?.trim();
  const channelSecret =
    creds?.channelSecret?.trim() || process.env.LINE_CHANNEL_SECRET?.trim();
  if (!channelId || !channelSecret) return null;

  const cacheKey = `${channelId}:${channelSecret.slice(0, 8)}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 60_000) {
    return cached.token;
  }

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: channelId,
    client_secret: channelSecret,
  });

  const res = await fetch('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Failed to issue LINE access token: ${res.status} ${errBody}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };

  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 900) * 1000,
  });
  return data.access_token;
}

export function verifyLineSignature(
  rawBody: string,
  signature: string | null,
  channelSecret?: string
): boolean {
  const secret = channelSecret?.trim() || process.env.LINE_CHANNEL_SECRET?.trim();
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

// ============================================================================
// Pure-Node Minimal PNG Encoder for LINE Rich Menu Image Uploads (1200x405)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a clean 1200x405 PNG banner matching LINE Rich Menu aspect ratio
 * (supports 1-button "Join Member" or 2-button "Order | Member Center" split).
 */
export function generateRichMenuPng(mode: 'pre_bind' | 'post_bind'): Buffer {
  const width = 1200;
  const height = 405;
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // PNG filter: None
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const border = x < 18 || x >= width - 18 || y < 18 || y >= height - 18;

      if (mode === 'pre_bind') {
        if (border) {
          raw[idx] = 248;
          raw[idx + 1] = 245;
          raw[idx + 2] = 240;
        } else if (x > 90 && x < width - 90 && y > 80 && y < height - 80) {
          // Warm Amber accent card
          raw[idx] = 217;
          raw[idx + 1] = 119;
          raw[idx + 2] = 6;
        } else {
          // Deep Espresso surface
          raw[idx] = 44;
          raw[idx + 1] = 34;
          raw[idx + 2] = 30;
        }
      } else {
        const isDivider = Math.abs(x - 600) <= 6;
        if (border || isDivider) {
          raw[idx] = 248;
          raw[idx + 1] = 245;
          raw[idx + 2] = 240;
        } else if (x < 600) {
          // Left half: Takeout Order (Warm Amber / Gold)
          const inner = x > 60 && x < 540 && y > 65 && y < height - 65;
          raw[idx] = inner ? 217 : 180;
          raw[idx + 1] = inner ? 119 : 83;
          raw[idx + 2] = inner ? 6 : 9;
        } else {
          // Right half: Member Center (Dark Espresso)
          const inner = x > 660 && x < 1140 && y > 65 && y < height - 65;
          raw[idx] = inner ? 68 : 44;
          raw[idx + 1] = inner ? 54 : 34;
          raw[idx + 2] = inner ? 48 : 30;
        }
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function pushLineMessages(
  token: string,
  to: string,
  messages: unknown[]
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ to, messages }),
  });
  if (!res.ok) {
    return { ok: false, error: await res.text() };
  }
  return { ok: true };
}

export async function linkUserRichMenu(
  token: string,
  userId: string,
  richMenuId: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(
    `https://api.line.me/v2/bot/user/${encodeURIComponent(userId)}/richmenu/${encodeURIComponent(richMenuId)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    return { ok: false, error: await res.text() };
  }
  return { ok: true };
}

async function createAndUploadRichMenu(
  token: string,
  menuPayload: Record<string, unknown>,
  pngBuffer: Buffer
): Promise<string> {
  const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(menuPayload),
  });
  if (!createRes.ok) {
    throw new Error(`Create richmenu failed: ${createRes.status} ${await createRes.text()}`);
  }
  const { richMenuId } = (await createRes.json()) as { richMenuId: string };

  const uploadRes = await fetch(
    `https://api-data.line.me/v2/bot/richmenu/${encodeURIComponent(richMenuId)}/content`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'image/png',
        Authorization: `Bearer ${token}`,
      },
      body: new Uint8Array(pngBuffer),
    }
  );
  if (!uploadRes.ok) {
    throw new Error(
      `Upload richmenu image failed: ${uploadRes.status} ${await uploadRes.text()}`
    );
  }
  return richMenuId;
}

export async function setupStoreRichMenus(options: {
  token: string;
  storeName: string;
  liffOrderUrl: string;
  liffMemberUrl: string;
}): Promise<{ preBindRichMenuId: string; postBindRichMenuId: string }> {
  const preMenuId = await createAndUploadRichMenu(
    options.token,
    {
      size: { width: 1200, height: 405 },
      selected: true,
      name: `${options.storeName} - 加入會員圖文選單`.slice(0, 300),
      chatBarText: '加入 LINE 會員',
      areas: [
        {
          bounds: { x: 0, y: 0, width: 1200, height: 405 },
          action: {
            type: 'uri',
            label: '加入會員綁定',
            uri: options.liffMemberUrl,
          },
        },
      ],
    },
    generateRichMenuPng('pre_bind')
  );

  const postMenuId = await createAndUploadRichMenu(
    options.token,
    {
      size: { width: 1200, height: 405 },
      selected: true,
      name: `${options.storeName} - 外帶點餐與會員中心`.slice(0, 300),
      chatBarText: '外帶點餐｜會員中心',
      areas: [
        {
          bounds: { x: 0, y: 0, width: 600, height: 405 },
          action: {
            type: 'uri',
            label: '外帶點餐',
            uri: options.liffOrderUrl,
          },
        },
        {
          bounds: { x: 600, y: 0, width: 600, height: 405 },
          action: {
            type: 'uri',
            label: '會員中心',
            uri: options.liffMemberUrl,
          },
        },
      ],
    },
    generateRichMenuPng('post_bind')
  );

  // Set pre-bind menu as default for all new OA followers
  await fetch(
    `https://api.line.me/v2/bot/user/all/richmenu/${encodeURIComponent(preMenuId)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${options.token}` },
    }
  );

  return {
    preBindRichMenuId: preMenuId,
    postBindRichMenuId: postMenuId,
  };
}
