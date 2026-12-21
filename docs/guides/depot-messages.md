# Private depot messages

## Rollout plan and user flow

1. Apply Backend/supabase/11_depot_messages.sql once before releasing the dashboard. It creates a private bucket, conversation policies, inbox query, call signalling and a cleanup job. The existing project already has this migration.
2. Use the speech bubble beside the bell on the doctor and owner dashboards. Doctors go directly to the counter. The owner sees all active doctors and can search by clinic or doctor. Open the inbox again to see new messages, including those sent while signed out. The AI guide has no connection to these conversations.
3. Show the newest 40 messages and load older history on demand. One check means sent, two mean opened in the conversation. The unread badge uses the server count. Realtime events trigger refreshes, with periodic checks in visible tabs if events are missed.
4. Use the image button to preview a JPG, PNG or WebP up to 6 MB. Use the microphone to record, stop, review, discard or send a voice note up to 90 seconds. Send text separately. Keep messages about orders and products. Avoid patient records.
5. Start or answer calls Monday through Saturday from 10 am until 8:30 pm India time. The database checks the clock on both actions. A connected call can finish after closing. The owner handles one call at a time. The incoming screen appears inside an open dashboard. No background phone alerts or call recording.
6. Verify on two signed-in devices on different networks. Test permissions, mute, video off, hang-up, decline and reconnect. Direct WebRTC uses Cloudflare STUN. Networks that block peer connections may require a TURN relay with short-lived credentials. A relay is not configured. If a connection fails, send a message instead.

## Operations

- Monitor private bucket growth. Messages persist until removed by an administrator or cascaded profile deletion. Storage objects require separate cleanup through the Storage API, including abandoned uploads. Never make the bucket public.
- Ringing expires after 45 seconds. Both peers refresh their connection every 15 seconds. Missing heartbeats expire after 50 seconds. A scheduled job removes expired call signalling every five minutes.
- For rollback, revert the dashboard release first. Preserve chat records and private media. Revoke authenticated access to the message and call tables if the feature must be disabled immediately.
