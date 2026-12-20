import crypto from 'node:crypto';
import zlib from 'node:zlib';

export interface StoreLineCredentials {
  channelId?: string;
  channelSecret?: string;
  channelAccessToken?: string;
  liffId?: string;
  oaBasicId?: string;
  managerLineUserId?: string;
  preBindRichMenuId?: string;
  postBindRichMenuId?: string;
  preBindRichMenuJson?: string;
  postBindRichMenuJson?: string;
  preBindImageDataUrl?: string;
  postBindImageDataUrl?: string;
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
 * Generates a clean PNG banner matching the declared LINE Rich Menu dimensions.
 */
export function generateRichMenuPng(
  mode: 'pre_bind' | 'post_bind',
  width = 1200,
  height = 405
): Buffer {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  const borderW = Math.max(12, Math.round(width * 0.015));
  const halfX = Math.round(width / 2);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // PNG filter: None
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const border = x < borderW || x >= width - borderW || y < borderW || y >= height - borderW;

      if (mode === 'pre_bind') {
        if (border) {
          raw[idx] = 248;
          raw[idx + 1] = 245;
          raw[idx + 2] = 240;
        } else if (
          x > width * 0.08 &&
          x < width * 0.92 &&
          y > height * 0.2 &&
          y < height * 0.8
        ) {
          raw[idx] = 217;
          raw[idx + 1] = 119;
          raw[idx + 2] = 6;
        } else {
          raw[idx] = 44;
          raw[idx + 1] = 34;
          raw[idx + 2] = 30;
        }
      } else {
        const isDivider = Math.abs(x - halfX) <= Math.max(4, Math.round(width * 0.004));
        if (border || isDivider) {
          raw[idx] = 248;
          raw[idx + 1] = 245;
          raw[idx + 2] = 240;
        } else if (x < halfX) {
          const inner =
            x > width * 0.05 &&
            x < halfX - width * 0.05 &&
            y > height * 0.16 &&
            y < height * 0.84;
          raw[idx] = inner ? 217 : 180;
          raw[idx + 1] = inner ? 119 : 83;
          raw[idx + 2] = inner ? 6 : 9;
        } else {
          const inner =
            x > halfX + width * 0.05 &&
            x < width * 0.95 &&
            y > height * 0.16 &&
            y < height * 0.84;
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
    return { ok: false, error: `${res.status} ${await res.text()}` };
  }
  return { ok: true };
}

export async function unlinkUserRichMenu(
  token: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(
    `https://api.line.me/v2/bot/user/${encodeURIComponent(userId)}/richmenu`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok && res.status !== 404) {
    return { ok: false, error: `${res.status} ${await res.text()}` };
  }
  return { ok: true };
}

export async function inspectLineRichMenus(
  token: string,
  userId?: string
): Promise<{
  defaultRichMenuId: string | null;
  richMenus: Array<{ richMenuId: string; name: string; chatBarText: string }>;
  userRichMenuId: string | null;
  userRichMenuError?: string;
  userProfileName?: string;
  userProfileError?: string;
}> {
  const headers = { Authorization: `Bearer ${token}` };

  const [listRes, defaultRes] = await Promise.all([
    fetch('https://api.line.me/v2/bot/richmenu/list', { headers }),
    fetch('https://api.line.me/v2/bot/user/all/richmenu', { headers }),
  ]);

  let richMenus: Array<{ richMenuId: string; name: string; chatBarText: string }> = [];
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      richmenus?: Array<{ richMenuId: string; name: string; chatBarText: string }>;
    };
    richMenus = listData.richmenus ?? [];
  }

  let defaultRichMenuId: string | null = null;
  if (defaultRes.ok) {
    const defData = (await defaultRes.json()) as { richMenuId?: string };
    defaultRichMenuId = defData.richMenuId ?? null;
  }

  let userRichMenuId: string | null = null;
  let userRichMenuError: string | undefined;
  let userProfileName: string | undefined;
  let userProfileError: string | undefined;

  if (userId?.trim()) {
    const uid = encodeURIComponent(userId.trim());
    const [userMenuRes, profileRes] = await Promise.all([
      fetch(`https://api.line.me/v2/bot/user/${uid}/richmenu`, { headers }),
      fetch(`https://api.line.me/v2/bot/profile/${uid}`, { headers }),
    ]);

    if (userMenuRes.ok) {
      const um = (await userMenuRes.json()) as { richMenuId?: string };
      userRichMenuId = um.richMenuId ?? null;
    } else if (userMenuRes.status !== 404) {
      userRichMenuError = `${userMenuRes.status} ${await userMenuRes.text()}`;
    }

    if (profileRes.ok) {
      const prof = (await profileRes.json()) as { displayName?: string };
      userProfileName = prof.displayName;
    } else {
      userProfileError = `${profileRes.status} ${await profileRes.text()}`;
    }
  }

  return {
    defaultRichMenuId,
    richMenus,
    userRichMenuId,
    userRichMenuError,
    userProfileName,
    userProfileError,
  };
}

function decodeRichMenuImageDataUrl(
  dataUrl: string | undefined,
  fallbackMode: 'pre_bind' | 'post_bind',
  width: number,
  height: number
): { buffer: Buffer; contentType: 'image/png' | 'image/jpeg' } {
  if (dataUrl && dataUrl.startsWith('data:image/')) {
    const match = /^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/i.exec(dataUrl.trim());
    if (match) {
      const mime = match[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
      return {
        buffer: Buffer.from(match[2], 'base64'),
        contentType: mime,
      };
    }
  }
  return {
    buffer: generateRichMenuPng(fallbackMode, width, height),
    contentType: 'image/png',
  };
}

function parseCustomRichMenuJson(
  rawJson: string | undefined,
  fallbackPayload: Record<string, unknown>,
  vars: { liffOrderUrl: string; liffMemberUrl: string }
): Record<string, unknown> {
  if (!rawJson || !rawJson.trim()) {
    return fallbackPayload;
  }
  const replaced = rawJson
    .replaceAll('{{LIFF_ORDER_URL}}', vars.liffOrderUrl)
    .replaceAll('{{LIFF_MEMBER_URL}}', vars.liffMemberUrl);
  const parsed = JSON.parse(replaced) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('圖文選單 JSON 格式必須為物件');
  }
  const size = parsed.size as { width?: unknown; height?: unknown } | undefined;
  if (!size || typeof size.width !== 'number' || typeof size.height !== 'number') {
    throw new Error('圖文選單 JSON 缺少有效的 size.width / size.height');
  }
  if (!Array.isArray(parsed.areas) || parsed.areas.length === 0) {
    throw new Error('圖文選單 JSON 至少需包含 1 個 areas 點擊熱區');
  }
  return {
    ...parsed,
    selected: typeof parsed.selected === 'boolean' ? parsed.selected : true,
    name: String(parsed.name || fallbackPayload.name || 'WarmPOS Rich Menu').slice(0, 300),
    chatBarText: String(parsed.chatBarText || fallbackPayload.chatBarText || '選單').slice(0, 14),
  };
}

async function createAndUploadRichMenu(
  token: string,
  menuPayload: Record<string, unknown>,
  imageBuffer: Buffer,
  contentType: 'image/png' | 'image/jpeg' = 'image/png'
): Promise<string> {
  const safePayload = {
    ...menuPayload,
    chatBarText: String(menuPayload.chatBarText || '選單').slice(0, 14),
    name: String(menuPayload.name || 'Rich Menu').slice(0, 300),
  };
  const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(safePayload),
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
        'Content-Type': contentType,
        Authorization: `Bearer ${token}`,
      },
      body: new Uint8Array(imageBuffer),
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
  preBindRichMenuJson?: string;
  postBindRichMenuJson?: string;
  preBindImageDataUrl?: string;
  postBindImageDataUrl?: string;
}): Promise<{ preBindRichMenuId: string; postBindRichMenuId: string }> {
  const defaultPrePayload = {
    size: { width: 2500, height: 843 },
    selected: true,
    name: `${options.storeName} - 加入會員圖文選單`.slice(0, 300),
    chatBarText: '加入 LINE 會員',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 2500, height: 843 },
        action: {
          type: 'uri',
          label: '加入會員綁定',
          uri: options.liffMemberUrl,
        },
      },
    ],
  };

  const defaultPostPayload = {
    size: { width: 2500, height: 843 },
    selected: true,
    name: `${options.storeName} - 外帶點餐與會員中心`.slice(0, 300),
    chatBarText: '外帶點餐｜會員中心',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 1250, height: 843 },
        action: {
          type: 'uri',
          label: '外帶點餐',
          uri: options.liffOrderUrl,
        },
      },
      {
        bounds: { x: 1250, y: 0, width: 1250, height: 843 },
        action: {
          type: 'uri',
          label: '會員中心',
          uri: options.liffMemberUrl,
        },
      },
    ],
  };

  const prePayload = parseCustomRichMenuJson(
    options.preBindRichMenuJson,
    defaultPrePayload,
    { liffOrderUrl: options.liffOrderUrl, liffMemberUrl: options.liffMemberUrl }
  );
  const postPayload = parseCustomRichMenuJson(
    options.postBindRichMenuJson,
    defaultPostPayload,
    { liffOrderUrl: options.liffOrderUrl, liffMemberUrl: options.liffMemberUrl }
  );

  const preSize = prePayload.size as { width: number; height: number };
  const postSize = postPayload.size as { width: number; height: number };
  const preImg = decodeRichMenuImageDataUrl(
    options.preBindImageDataUrl,
    'pre_bind',
    preSize.width,
    preSize.height
  );
  const postImg = decodeRichMenuImageDataUrl(
    options.postBindImageDataUrl,
    'post_bind',
    postSize.width,
    postSize.height
  );

  const preMenuId = await createAndUploadRichMenu(
    options.token,
    prePayload,
    preImg.buffer,
    preImg.contentType
  );

  const postMenuId = await createAndUploadRichMenu(
    options.token,
    postPayload,
    postImg.buffer,
    postImg.contentType
  );

  // Set pre-bind menu as default for all new OA followers
  const defaultRes = await fetch(
    `https://api.line.me/v2/bot/user/all/richmenu/${encodeURIComponent(preMenuId)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${options.token}` },
    }
  );
  if (!defaultRes.ok) {
    throw new Error(
      `Set default richmenu failed: ${defaultRes.status} ${await defaultRes.text()}`
    );
  }

  return {
    preBindRichMenuId: preMenuId,
    postBindRichMenuId: postMenuId,
  };
}
