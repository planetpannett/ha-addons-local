# Changelog

Experimental E10 build of eufy-mega-security (base 0.1.275).

## 0.1.275.4 (2 Dec 2026)

- **Diagnostic only.** On hardware, 0.1.275.3 sent the SCTP INIT over the working DTLS link but the E10 never answered (`association=2`, then closed after ~27 s); video and rollover were unaffected. This build logs `e10_quality_offer` once per call: the offer's section kinds, BUNDLE membership, ports, sctp-port, max-message-size and attribute names (no addresses, keys, fingerprints or ids), to see whether the data section expects its own connection.

## 0.1.275.3 (2 Dec 2026)

- **E10 live quality, second try.** On hardware, 0.1.275.2 kept the E10's data channel but it never opened (no `e10_quality_channel_open`), so no request was sent; video stayed 1920×1080. The peer library makes the answering side wait for the camera to start the data link, and the camera didn't. Now the gateway starts it (`experimental_e10_quality_sctp_role: client`, default), using the stream ids of its DTLS role. `server` restores the 0.1.275.2 behaviour.
- **New log lines:** `e10_quality_sctp role=client init_sent=true`, `e10_quality_sctp state=connected|closed`, and `e10_quality_sctp_stalled association=N dtls=STATE` if the link isn't up 15 s after the answer.
- Still off unless `experimental_e10_live_quality` is set.

## 0.1.275.2 (2 Dec 2026)

- **New: E10 live quality** (`experimental_e10_live_quality`, default `off`, untested on hardware). Asks each E10 call for a live quality (`2k` for full resolution) over the data channel the camera offers. Uses the S350's quality command; not confirmed on the E10 yet. Video carries on unchanged if the camera ignores it or the channel fails. Log lines: `e10_quality_*`.
- Background: the E10's RTSP stream measured 1920×1080 at 15 fps; the sensor is 2688×1520 at 15 fps, and the app's 2K setting is not saved on the camera.
- With the option off, E10 calls are exactly as before (the data section is still rejected).
- Tests: `test-e10/e10-live-quality.test.ts` covers the offer/answer with and without the data section and the 2K request bytes.

## 0.1.275.1 (21 Nov 2026)

- **Rebased on upstream 0.1.275** (from 0.1.259): picks up 16 upstream releases of fixes, including upstream's own E10 work (relay permission renewal, keepalive profile, keeping connected E10 video after a signalling hangup). Upstream still documents the E10 five-minute stop as unresolved, so the call rollover here is unchanged.
- All E10 options are unchanged and keep their defaults. With call rollover on, a signalling hangup still ends the call so the next call takes over (as before); with it off, upstream's keep-video-after-hangup applies.
- Route log now also runs alongside upstream's peer-evidence tracking.
- Not yet hardware-tested on this base: check the stream for 15+ min after updating (rollover lines in the log), and roll back if anything regresses.

## 0.1.259.8 (20 Nov 2026)

- **Route log fix:** an E10 call is now reported as `path=lan lan=true` when no relay is used and the camera's address is private, including the `prflx` route the E10 actually uses. Before this it was wrongly shown as `path=nat`. Log-only change.
- **Tested on hardware:** with **no relay** on, all calls ran on the LAN, rollover was clean every ~4.5 min, and there were no recoveries or errors.

## 0.1.259.7 (20 Nov 2026)

- **New: route log** (on by default, value-free): each E10 call logs whether video went over the LAN, a NAT route or Eufy's relay.
- **New: no relay** (off by default): E10 calls never use Eufy's video relay, so video can only go direct.
- **New: local stream key** (empty = off): a fixed key that opens E10 `live.ts` / `live.h264` URLs only, for a permanent go2rtc/Frigate link.
- **New: LAN probe** (off by default, read-only): checks whether the E10 answers a local PPCS lookup. Result on current firmware: it does not.
- **Options:** reconnect after a refused call is now switchable; every E10 option has a label and description; the country defaults to GB.
- **Versioning:** plain numbers (`0.1.259.N`) so HA's Update button works. `-e10x7` was not seen as newer than `-e10x6`.
- **Testing:** fake-camera tests (`npm run test:e10`), and GitHub CI (typecheck, tests, build, HA version check) on every push.
- **Tested on hardware:** about 38 min continuous, 8 rollovers, one call at a time, ~15 fps.

## 0.1.259-e10x6 and earlier

- E10 call rollover (`overlap` or `sequential`), health guard, reconnect after refusal and signal tolerance. See the README.

## Rollback

Branch `backup/pre-e10x7` holds the e10x6 version. HA keeps its own backup when you update with "Keep backup" on.
