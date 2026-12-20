import crypto from 'node:crypto';

let cachedStatelessToken: { token: string; expiresAt: number } | null = null;

/**
 * Resolves a usable LINE Messaging API Channel Access Token.
 * Prefers explicit LINE_CHANNEL_ACCESS_TOKEN; otherwise issues a stateless
 * token via LINE OAuth v3 using LINE_CHANNEL_ID + LINE_CHANNEL_SECRET.
 */
export async function getLineAccessToken(): Promise<string | null> {
  const staticToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  if (staticToken) return staticToken;

  const channelId = process.env.LINE_CHANNEL_ID?.trim();
  const channelSecret = process.env.LINE_CHANNEL_SECRET?.trim();
  if (!channelId || !channelSecret) return null;

  if (cachedStatelessToken && Date.now() < cachedStatelessToken.expiresAt - 60_000) {
    return cachedStatelessToken.token;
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

  cachedStatelessToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 900) * 1000,
  };
  return cachedStatelessToken.token;
}

export function verifyLineSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET?.trim();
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
