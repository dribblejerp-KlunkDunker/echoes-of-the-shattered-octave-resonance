# M5 physical two-phone co-op gate

**Date:** 4 December 2026

**Result:** **BLOCKED — not run**

**Gate:** host and guest on two physical phones over the public PeerJS broker; guest guard; forced mid-battle reconnect.

## Why blocked

The cloud workspace has no physical phone or device bridge:

- `adb`, `idevice_id`, `ideviceinfo`, `ios_webkit_debug_proxy` and `scrcpy` are not installed.
- There is no `/dev/bus/usb`, no Bluetooth device and no `DISPLAY`.
- Only the chat's remote cloud browser is available; it is not a physical device.

The public PeerJS endpoint was reachable (`HTTP 200` from `https://0.peerjs.com/peerjs/id`) and the app server was reachable. Reachability is not a two-phone run.

## Existing software-only evidence

`NIGHT-REPORT.md` “Public PeerJS follow-up — 4 December 2026” records, between two independent Chromium contexts over the public broker:

- host/join: pass;
- guest guard in a view-only shared battle: pass;
- forced data-channel drop and automatic reconnect, same round: pass;
- banner hidden and guest view-only: pass;
- known failure: attack and song effects resolve, but their host log lines are missing, likely because of the log trim at `js/resonance/game2d.js:2671`.

That evidence is **not** the physical gate.

## How to run the gate

1. Open the app on two physical phones from a **public HTTPS static host** (for example GitHub Pages) or from a **signed-in preview** on both phones. `http://127.0.0.1:3000` is unreachable from phones, and the chat preview returns 403 without the owner's session.
2. Host: **Play Together → Host**; note the six-letter room code.
3. Guest: **Play Together → Join** with the code; confirm both sides show connected.
4. Host: walk into a Cacophony Hound battle. The guest should receive the view-only battle with no banner.
5. Guest's turn: tap **Guard**. The host should show the guard notice/log, and the next blow should be reduced.
6. Mid-battle: turn off the guest's network for 2–3 seconds, then turn it back on. Confirm the guest reconnects to the same room, battle and round without a new join.
7. Record phone models, OS/browser versions, networks, room code, timestamps and screenshots. Mark **PASS** only if steps 4–6 all succeed.

**Status:** blocked until two physical phones are available. No physical pass is claimed.
