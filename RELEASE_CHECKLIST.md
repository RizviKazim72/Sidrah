# SIDRA release checklist

## Configuration

- Set `NODE_ENV=production`, `MONGODB_URI` and a unique `JWT_SECRET` of at least 32 characters. Rotate any secret previously used with demo sign-in.
- Configure `CORS_ORIGINS` with the exact allowed web origins. Native requests without an Origin header remain supported.
- Terminate TLS at a trusted reverse proxy. Set `EXPO_PUBLIC_API_BASE_URL` to the HTTPS API address before building the mobile app.
- Keep `ENABLE_DEMO_AUTH` off. Phone and Google endpoints are disabled in production until verified OTP and Google identity-token flows are implemented.
- Use email/password sign-in for new production accounts. Existing demo-only accounts need a verified recovery or migration process.

## Security and operations

- Media URLs under `/uploads/audio` and `/uploads/covers` are publicly readable. Add authenticated streaming or short-lived signed URLs before storing private user media.
- Replace token storage in AsyncStorage with platform secure storage before a public release.
- Enforce shared rate limits, upload quotas and request limits at the edge. The built-in login limiter is per process and uses the direct peer address.
- Isolate conversion workers, restrict outbound network access, and enforce CPU, memory, disk and execution limits. Social links are host-allowlisted, but downloaders can follow redirects.
- Back up MongoDB and media storage, test restoration, and configure monitoring and log redaction.
- Verify font licensing and distribution rights for bundled fonts.

## Verification

- Run `npx expo lint` and `npx tsc --noEmit` in `mobile`, then `npm run typecheck` and `npm run build` in `backend`.
- Test sign-in, expired sessions, offline recovery, search, uploads, conversion and playback on real Android and iOS devices.
- Test long-press and drag, delete confirmation, restore, large text, Arabic RTL, screen readers and hardware back navigation.
- Check production API access controls and test with two separate accounts before release.
