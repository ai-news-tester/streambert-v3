# Streambert for Samsung TV (Tizen)

A stripped-down, dependency-free version of Streambert for Tizen-based Samsung
Smart TVs (2017+). ~50 KB of HTML/CSS/JS — no React, no Electron, no build step.

**What's in:** Home rows (trending/popular), Search, detail pages, season &
episode pickers, 5 source players (Vidfast, VidSrc, VidLink, Vidrift,
MultiEmbed), subtitle language, full remote/D-pad navigation.

**What's out (TV platform limits):** ad-block, Discord Rich Presence, popout
window, request-header tricks. TMDB is called directly — TV networks don't
need the desktop proxy.

## Install on your TV (one-time, ~15 minutes)

1. **Put the TV in developer mode:**
   - Samsung TV → Apps → press `12345` on the remote → enter the IP shown
     for "Developer mode" → enable it → reboot the TV when asked.
2. **Install Tizen Studio** on your PC: https://developer.tizen.org/development/tizen-studio/download
   (install the main IDE + "TV Extensions" package).
3. **Create a Samsung certificate:** Tizen Studio → Tools → Certificate
   Manager → "+" → Samsung account login → create a *TV* profile certificate.
   When prompted, add your TV's **DUID** (Device Manager → your TV → copy DUID).
4. **Build the package:** `scripts/build-tizen.sh` → produces `streambert-tizen.wgt`
   (with the TMDB token baked in; changeable on the TV in Settings).
5. **Deploy:** Tizen Studio → Device Manager → connect your TV (same Wi-Fi,
   it asks for the dev-mode PIN) → right-click the project → *Run As →
   Tizen Web Application*. Or CLI: `tizen install -n streambert-tizen.wgt -t <tv-name>`.

## Notes

- The TMDB token lives in `js/config.js` (baked at build time) and can be
  overridden per TV in Settings → TMDB token (stored in localStorage).
- If a source misbehaves on TV, cycle Source with the button in the player bar.
- Back/Return key on the remote goes back a screen; long-press/again on Home
  exits the app (Tizen convention).
