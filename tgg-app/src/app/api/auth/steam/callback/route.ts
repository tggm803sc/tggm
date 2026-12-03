import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { PLAYER_COOKIE } from '@/lib/world/auth';
import { createPlayerSessionToken, PLAYER_SESSION_MAX_AGE_SECONDS } from '@/lib/world/session';
import { readVerifiedSteamId } from '@/lib/world/steam-openid';

export async function GET(request: NextRequest) {
  const expectedState = request.cookies.get('tgg_steam_state')?.value;
  const state = request.nextUrl.searchParams.get('state');
  if (!expectedState || state !== expectedState) {
    return NextResponse.json({ error: 'invalid_state' }, { status: 401 });
  }

  const callbackUrl = process.env.STEAM_OPENID_CALLBACK_URL;
  if (!callbackUrl) return NextResponse.json({ error: 'steam_not_configured' }, { status: 503 });
  const steamId = readVerifiedSteamId(request.nextUrl.searchParams, callbackUrl, expectedState);
  if (!steamId) return NextResponse.json({ error: 'invalid_steam_identity' }, { status: 400 });

  const verify = new URLSearchParams(request.nextUrl.searchParams);
  verify.set('openid.mode', 'check_authentication');
  let verification: Response;
  try {
    verification = await fetch('https://steamcommunity.com/openid/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: verify.toString(),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return NextResponse.json({ error: 'steam_verification_unavailable' }, { status: 502 });
  }
  const verificationBody = await verification.text();
  if (!verification.ok || !/(?:^|\\r?\\n)is_valid:true(?:\\r?\\n|$)/.test(verificationBody)) {
    return NextResponse.json({ error: 'steam_verification_failed' }, { status: 401 });
  }

  const player = await db.tggPlayer.upsert({
    where: { steamId },
    update: {},
    create: { steamId },
  });
  const token = createPlayerSessionToken(player.id);
  if (!token) {
    return NextResponse.json({ error: 'player_session_not_configured' }, { status: 503 });
  }

  const response = NextResponse.redirect(new URL('/?steam=connected', request.url));
  response.cookies.delete('tgg_steam_state');
  response.cookies.set(PLAYER_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: PLAYER_SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
