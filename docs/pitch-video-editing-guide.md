# Crier: Pitch Video Recording and Editing Guide

Companion to `docs/pitch-video-script.md`. Scene numbers here match the numbered parts of the script. Target length 6:30–6:50, hard limit 7:00.

---

## 1. Output spec

| Item | Setting |
|---|---|
| Resolution | 1920×1080, 30 fps |
| Screen capture | Browser at 1920 px wide, zoom 100% (OBS or the Windows recorder, 30 fps) |
| Phone capture | Built-in screen recorder, portrait, Do Not Disturb on |
| Voice-over | ElevenLabs, one clip per script part, same voice and settings for all |
| Export | MP4 (H.264), 12–16 Mbps, AAC 48 kHz, loudness around −14 LUFS |
| Upload | YouTube or Loom, unlisted, link in the submission |

---

## 2. Before recording

### Wallets and data

| Prep | Why | Scene |
|---|---|---|
| **Wallet A (caller)** with at least 350 mUSDC: 50 per rung (up to 4) plus a 10 stake plus spare | Making a call, ladder, stake | 5, 9 |
| **Wallet B (follower)** with at least 100 mUSDC | Back, Fade, copy vault | 7, 10 |
| Fund both wallets **before** the session. Don't record the "Get mUSDC" button: the faucet is rate-limited per network | Avoids a failed top-up on camera | all |
| B has **followed A** and has **linked Telegram** to @crier_trade_bot (on `/me`) | Telegram alerts arrive during the session | 10 |
| B has a **copy vault on A** (Back, small amount per call), opened before A posts the main call | Shows "Copied" on `/me` after A's new call | 10 |
| One **settled call that B won** (see the session plan below) | Claim scene | 8 |
| A caller profile with settled calls, fees above zero and ideally "Liquidity to collect" (A, or "Crier house") | Profile numbers are not empty | 9, 10 |

### Browser

- Close the top notice bar with its **×** before recording. It stays closed for the browser session.
- Hide bookmarks and extensions, and use a clean profile without other tabs.
- Turn on cursor highlighting in the recorder if available.
- Turn off system notifications.

### Phone

- Telegram logged in, chat with @crier_trade_bot open, Solflare installed with wallet B (or the phone browser with the instant wallet).
- Turn on Do Not Disturb, but allow Telegram so the alert banner shows on screen.
- Battery above 50%, brightness up, no personal chats visible.

---

## 3. Recording session plan (about 60 minutes)

The minimum call length is 16 minutes. Telegram sends "⏳ 15 minutes left" once a call is inside its last 15 minutes, and "🎯 … RIGHT" after it settles.

| Time | Action | Record |
|---|---|---|
| T−30 | A creates **call P**: SOL above a target a few percent **under** the live price, expiry about 20 minutes (likely to settle RIGHT). B Backs P with 10 | Nothing, or keep as spare footage |
| T−25 | Check B's phone gets "📣 New call" and then "⏳ 15 minutes left" for P | **R5a, R5b** (phone) |
| T0 | A makes the **main call Q** with a thesis and the ladder on (scene 5). Phone records at the same time | **R2** (desktop), **R5a** again if needed |
| T+1 | Within 10 minutes of Q being created, A stakes on Q (the stake box only shows to the caller in that window) | **R3** |
| T+3 | A shares Q: share card, "Post on X", "Open in Solflare" | **R4**, **R6** |
| T+5 | B opens Q's link on the phone from Telegram or X, Backs it in Solflare | **R7** |
| T+8 | Second wallet (or B on desktop) Fades Q; odds bar moves; Sell now; post a take and vote on one | **R8** |
| T+10 | P passes its deadline. Record P's page going to Settled, then B's phone getting "🎯 … RIGHT", tap **Claim now**, claim on `/me` | **R9**, **R5c** |
| T+15 | Profiles, `/callers`, `/season`, `/stats`, `/me` with copy vault | **R10–R12** |
| Any time | Hook mock-ups and landing B-roll | **R1**, **R13** |

If the keeper settles P before you are ready, show P already settled. The script says the keeper does it "within a minute or two", so that still matches.

---

## 4. Recording list

| ID | Source | What to capture | Raw length |
|---|---|---|---|
| R1 | Design tool (Figma or Canva) | **Fictional** caller post "SOL under $50 by Friday" (made-up handle and avatar), a calendar to Friday, SOL $62, the post turning into "This post was deleted". Montage cards: "VIP group: $99/month", an argument thread in the replies | 30 s |
| R2 | Desktop, wallet A | `/new`: sentence, live gauge, a target far off to show it refused, then fixed. Thesis text and its fingerprint bar. Ladder switch with 2–3 rungs. Sign in wallet. Call page appears | 90 s |
| R3 | Desktop, wallet A | Stake box on Q: stake 10, badge appears | 20 s |
| R4 | Desktop, wallet A | Share card opening, "Post on X" composer prefilled, "Open in Solflare" button | 20 s |
| R5a | **Phone, Telegram** | "📣 New call …" alert banner, then the message with "Back it or fade it" | 15 s |
| R5b | **Phone, Telegram** | "⏳ 15 minutes left …" message | 10 s |
| R5c | **Phone, Telegram** | "🎯 Settled … RIGHT · Your Back pays …", tap **Claim now**, lands on `/me` | 20 s |
| R6 | **X (desktop or phone)**, your own account | The posted link unfurling as the Crier card (can be a draft, don't need to publish) | 10 s |
| R7 | **Phone, Telegram + Solflare** | Tap the call link in Telegram, page opens in Solflare's browser, choose an amount, "Back", Solflare approval, confirmation | 45 s |
| R8 | Desktop, second wallet | Fade, odds bar shifting, "Your position", "Sell now", writing a take, Agree on someone's take | 60 s |
| R9 | Desktop | P's page at the deadline: awaiting settlement, then Settled with the result; `/me` with "Claim all" | 40 s |
| R10 | Desktop, wallet B | Profile of A: hit rate, edge, contrarian, history, "If you had copied", Follow button, Copy panel | 45 s |
| R11 | Desktop, wallet B | Landing, Following tab, `/callers` changing sort (Hit rate, Edge, Contrarian), `/season` | 40 s |
| R12 | Desktop, wallet A | A's own profile: fees to withdraw, liquidity to collect, record; `/stats` | 30 s |
| R13 | Desktop | Landing hero: drag the card row left and right, scroll to Live calls; ending on the hero for the close | 30 s |

**External apps you record yourself:** Telegram on the phone (R5a, R5b, R5c, R7), Solflare on the phone (R7), X (R6). Everything else is the Crier site in the desktop browser.

---

## 5. Edit timeline

| Scene | Time | Footage | On-screen text and effects |
|---|---|---|---|
| 1. Hook | 0:00–0:20 | R1 post, calendar, chart, "deleted" | Typewriter on the post. Slight push-in on "Deleted" |
| 2. Problem | 0:20–0:42 | R1 montage cards | Three quick cuts, one per sentence |
| 3. What Crier is | 0:42–1:02 | R13 hero, card row dragging | Big words in sync with the VO: **Back it.** / **Fade it.** |
| 4. Goal | 1:02–1:20 | R13 scroll to Live calls, then R11 `/callers` | Lower third: "Caller → Follower" |
| 5. Making a call | 1:20–2:15 | R2 | Lower third **"Caller"**. Zoom 120–130% on: gauge and odds, the refused target, the fingerprint bar, ladder rungs. Speed up typing 2×. Cut the wallet wait to under 1 s |
| 6. Sharing | 2:15–2:30 | R4, R6 | Split screen: share card on the left, X unfurl on the right |
| 7. Back, Fade, sell, takes | 2:30–3:30 | R7 (phone), R8 | Lower third **"Follower"**. Phone footage inside a phone frame, centred on the dark background. Zoom on the payout before signing, then on the odds bar moving after the Fade |
| 8. Settlement, claim | 3:30–3:57 | R9, R5c | Text: "Settled by Pyth, checked on-chain". Phone and desktop side by side for Claim now → `/me` |
| 9. Caller payoff | 3:57–4:32 | R12, R3 | Lower third **"Caller"**. Highlight box on fees, liquidity to collect, then the stake badge |
| 10. Choosing who to trust | 4:32–5:40 | R10, R11, R5a, R5b, `/me` copy vault | Lower third **"Follower"**. Each sentence gets its own shot: sort pills, "If you had copied", Follow + Following tab, phone alerts, copy panel + "Copied", `/season` |
| 11. Business model | 5:40–6:18 | Simple animated diagram, then R12 `/stats` | Diagram: Trade fee → half to the market → caller 80% / Crier 20%; Missed stake → Crier treasury |
| 12. Why Solana | 6:18–6:40 | Diagram: Call → pm-AMM market → Pyth → caller fee | Logos: Solana, pm-AMM, Pyth, Solflare, Phoenix |
| 13. Close | 6:40–6:50 | R13 hero | Logo, site URL, GitHub URL |

---

## 6. Editing rules

- **Pacing.** Cut every loading spinner and wallet wait to under one second. Never leave the screen idle for more than two seconds of VO.
- **Zoom.** Punch in (120–130%) whenever the VO names a specific number or button, and pull back out before the next shot. Ease in and out over 0.3 s.
- **Cursor.** Keep it slow and purposeful. Re-record any take where the cursor wanders.
- **Lower thirds.** Only "Caller" and "Follower", so the judges always know whose point of view they are watching.
- **Subtitles.** Burn in English captions from the script text, max two lines, bottom centre, white on a translucent dark box.
- **Music.** One royalty-free track, calm and modern, ducked to about −22 dB under the VO and up to about −16 dB in the gaps. Fade out under scene 13.
- **Sound effects.** At most a soft click on Back or Fade and a short chime on the RIGHT alert. Nothing else.
- **Transitions.** Hard cuts by default. One quick whip between the caller and follower halves (between scenes 6 and 7).
- **Phone footage.** Crop the status bar if it shows personal info. Put the phone frame on the ink (#000) background so it matches the site.
- **Colour.** Match the site palette for every overlay: orange #ff6000, ink #000, paper #f4f1ea.

---

## 7. Keep out of the video

- Any real person's name, handle, avatar or post in the hook. The opening post must be visibly fictional.
- Seed phrases, private keys, RPC URLs, Railway or Vercel dashboards, `.env` files.
- The "Get mUSDC" faucet button and any failed transaction.
- Long close-ups of balances. Show them briefly when the scene needs them.
- Any claim that this is live with real money, or traction numbers you haven't checked on `/stats` that day.

---

## 8. If it runs over 7:00

Cut in this order, top first:

1. Part 7: "Changed your mind? Sell any time before the deadline." and the Sell now shot.
2. Part 10: the season sentence and the `/season` shot.
3. Part 6: shorten to "Every call gets its own share card that opens straight in Solflare."
4. Part 9: the stake paragraph (keep it if possible: few other prediction apps have it).
5. Part 12: the last sentence about pm-AMM liquidity.

Always keep: hook, what Crier is, making a call, Back and Fade, settlement and claim, the caller earning fees, the Telegram alerts and copy vault, and the business model.

---

## 9. Final check before upload

- [ ] Length is 7:00 or less.
- [ ] Every VO part lines up with footage showing the same thing.
- [ ] The hook post is fictional and nothing personal is visible.
- [ ] Captions match the VO.
- [ ] Audio peaks below −1 dB and the music never drowns out the voice.
- [ ] Watch it once on a phone at normal size: is all on-screen text readable?
- [ ] Unlisted link opens in a private browser window.
