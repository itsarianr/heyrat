# «حال» v1: build plan

## 0. Rules for the model that builds this

1. Read this whole file first. Then read every file in section 2.
2. Build **one step only**. Then stop, report, and wait for approval.
3. Do not add features, libraries, fonts, or refactors that this plan does not ask for.
4. Do not commit or push unless the user asks.
5. **Never run a command on a VPS or remote host** without showing the exact command and getting approval for it.
6. Do only a basic check, in one browser, on a mobile viewport. Open the changed screen and confirm the change is visible. Do not test every control, theme, browser, or edge case. The user will check the rest. Do not report "done" from reading code.
7. If the plan and the code disagree, or something is unclear, ask. Do not guess.
8. All UI text is Persian, RTL. Use the exact strings in this plan.
9. Report format: what changed (files), the one basic check you did, and what the user should check.

## 1. Product

A user picks **one couplet** and turns it into a beautiful 9:16 card that shows their mood. They share it with someone or on Stories. The couplet is the hero. Share is the main job. Updating the profile is not part of this flow.

Flow: **search or read → couplet share icon → card → share or download**

- The card appears immediately, ready to share. All edits are optional.
- Guests can create, share, and download. No login wall.
- Sharing or downloading the card does not save it to the profile.
- The old profile «حال» stays as it is until a later version.

**Not in this v1 share flow:** saving the new card to the profile, deleting saved cards, mood-based suggestions, multiple couplets on one card, feed, likes, streaks, GPS, notes, photo backgrounds, manual line breaks, more card styles.

Multi-couplet share stays on the poem share button. It still uses the old selection flow and the old image share. Do not change that image share.

## 2. Code you must read

| File | Why |
|---|---|
| `mockups/haal-cards/{index.html,cards.css,cards.js,logo.js,render.sh}` | **Design source of truth** |
| `server.js` | `assetUrl`, `app.locals.assets`, `resolveCoupletLikeInput`, `/api/mind-couplet`, `/:username` route |
| `db.js` | `mind_couplets` table and the `ALTER TABLE` pattern |
| `public/client.js` | `initCoupletMenus`, `setMindCoupletFromTreasure`, `shareCanvas`, `showToast`, `window.AUTH` |
| `views/partials/couplet-actions.ejs` | Couplet menu on the poem page (also used in focus mode) |
| `views/favorites.ejs` | گنجینه menu. It exists **twice**: EJS markup and `itemHtml()` |
| `views/profile.ejs` | Current «حال» block and history sheet |
| `views/poem.ejs` | Existing share sheet. Reuse its visual patterns |
| `public/styles.css` | Theme variables (`--theme-bg`, `--theme-text`, `--accent`) |

Stack: Express 5, EJS, SQLite, plain JavaScript. No build step. No test suite.

## 3. Design specification

The mockups are approved. Match them. Open `mockups/haal-cards/index.html` to see them.

### 3.1 Cards

Canvas is **1080 × 1920**. Four styles, with these ids:

| id | Name in UI | Look |
|---|---|---|
| `noghte` | سه‌نقطه | Logo dots, large (**default**) |
| `kashi` | کاشی | Persian tiles and arch |
| `mahtab` | مهتاب | Moon and Damavand |
| `poster` | پوستر | Vintage film poster |

Show the styles in this order.

### 3.2 Hierarchy (all styles)

1. **Poem:** couplet, then poet directly under it.
2. **Moment:** mood chip and place chip, then the time label.
3. **Signature:** `heyraan.com/username` (guest: `heyraan.com`).

Each verse is **exactly one line**. Never wrap or split a verse. Shrink the font until it fits.

### 3.3 Fonts (maximum three files)

| Canvas family | File | Weights |
|---|---|---|
| `HaalRavi` | `public/Ravi-VF.ttf` (exists) | `100 900` |
| `HaalNastaliq` | `NotoNastaliq.ttf` | `400 700` |
| `HaalAmiri` | `Amiri-Bold.ttf` | `400` |

- Copy the two new files from `mockups/haal-cards/fonts/` to `public/fonts/haal/`. Add their OFL license files.
- Declare `HaalRavi` as a **new** family with the weight range. Do not edit the existing `Ravi` rule, because that changes bold text on the whole site.
- The URL line uses the system mono stack that the profile uses: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace`, weight **400**. This is not a new file.
- Load these fonts only when the card UI opens. Await `document.fonts.load()` for every weight before you draw.

### 3.4 Layout numbers

Shared meta block, anchored by its **bottom** edge, top to bottom:

| Row | Height | Gap after | Text |
|---|---|---|---|
| Chips | 74 | 18 | Ravi 600, 34px |
| Time label | 51 | 40 | Ravi 500 (600 on `poster`), 32px |
| URL | 51 | — | mono 400, 32px |

- Chip: full pill, side padding 28, icon 36, gap 12 between icon and text, gap 16 between chips.
- RTL order: mood chip is first (on the right). In each chip the icon is on the right of the text.
- Mood icon is **always the moon**: `M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z`
- Pin icon: path `M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z` plus circle `(12, 10, r=3)`.
- Icons use a 24-unit box, stroke 2, round caps and joins, no fill.
- If mood and place are both empty, remove the chips row and its gap.

Per style:

| | `kashi` | `mahtab` | `poster` | `noghte` |
|---|---|---|---|---|
| Alignment | center x=540 | center x=540 | right x=1000 | right x=990 |
| Verse font | Amiri (bold file, draw at weight 400) | Nastaliq 400 | Ravi 900 | Ravi 800 |
| Max verse size | 80 | 74 | 110 | 84 |
| Max verse width | 770 | 880 | 920 | 900 |
| Line height | 2.0 | 2.3 | 1.6 | 1.8 |
| Verse 1 / 2 color | `#fffaf0` / `#8fe3dc` | `#fff3df` both | `#a80f3c` / `#14357f` | `#fff` / `#ffc2ad` |
| Poet | Amiri 50, `#f2bd4b` | Ravi 700 42, `#ffd9b8` | Ravi 900 58, `#14357f` | Ravi 600 46, `#f7d44c` |
| Gap verse → poet | 32 | 24 | 36 | 28 |
| Poem position | centered in box y 640–1160 | bottom at y=1130 | top at y=620 | top at y=890 |
| Meta bottom | y=1460 | **y=1720** | y=1600 | y=1600 |
| Meta text color | `#fffaf0` | `#fff3df` | `#5e0a24` | `#fff` |
| Chip background | `rgba(31,167,163,.24)` | `rgba(255,243,223,.14)` | `#5e0a24` | `rgba(255,255,255,.13)` |
| Chip text | `#d5f7f3` | `#fff3df` | `#ffd66b` | `#fff` |

Poet line height is 1.6.

Font size rule:
- `kashi`, `mahtab`, `noghte`: both verses use the **same** size. The longer verse sets it.
- `poster`: each verse gets its **own** size so it fills the width (up to the max).

## 4. Technical design

### 4.1 Draw with Canvas 2D, not html2canvas

html2canvas cannot reliably draw these effects or Persian text. Write one renderer. The preview **is** the exported canvas, scaled down with CSS. So preview and export are always the same.

```js
// public/haal/card.js
window.HaalCard = {
  STYLES,   // ordered list of {id, name}
  MOODS,    // allowed mood words
  render(canvas, { verses, poetName, mood, place, whenLabel, username }, styleId, scale) // returns a Promise
};
```

- `scale` 1 gives 1080×1920. Profile thumbnails use 0.3.
- Backgrounds are images with no text: `public/haal/bg/<id>.jpg` (quality about 90).
  Run `zsh mockups/haal-cards/render.sh` to make `out/bg-<id>.png`, then convert with `sips -s format jpeg -s formatOptions 90`. Delete old files in `out/` first.
- Background URLs and new scripts get a content hash with `assetUrl()`. Pass the URLs to the page.
- Text: `ctx.direction = 'rtl'` (`'ltr'` for the URL). `textBaseline = 'alphabetic'`.
- To match CSS line boxes, use:
  `baseline = lineTop + (lineHeight - (fontBoundingBoxAscent + fontBoundingBoxDescent)) / 2 + fontBoundingBoxAscent`
- Fit: measure with `ctx.measureText` at 100px, then `size = min(max, maxWidth / measured * 100)`.
- A very long place must never leave the card. Shorten it with «…».
- If the second verse is empty, draw one line.
- Do not change the existing multi-couplet image share.

### 4.2 Time label

Format: `چهارشنبه، نیمه‌شب، ۲ دی`. Use the device time and `Intl.DateTimeFormat('fa-IR-u-ca-persian', …)` with `formatToParts`, so you control the order.

| Hours | Word |
|---|---|
| 03–05 | سحر |
| 05–11 | صبح |
| 11–14 | ظهر |
| 14–17 | بعدازظهر |
| 17–20 | غروب |
| 20–23 | شب |
| 23–03 | نیمه‌شب |

Each range includes its start hour and excludes its end hour.

### 4.3 Share and download

**Important:** iOS allows `navigator.share` only directly after a tap. Font loading and `toBlob` before the call can break it.

- After each change, render and prepare the PNG `File` in the background. Keep the newest one.
- Disable the buttons until the file is ready. Ignore results from older renders.
- In the tap handler, call `navigator.share({ files: [file] })` at once. Send no text and no URL.
- `AbortError` (user cancelled) is not an error.
- If file sharing is not available, download `heyraan-haal.png`.
- In in-app browsers (Instagram, Telegram), download can fail. Also show the image as an `<img>` with: «برای ذخیره، تصویر را نگه دارید.»

## 5. Steps

### Step 1: card renderer

**Build**
- Fonts, backgrounds, and `public/haal/card.js` as specified.
- A temporary page `public/haal/test.html`: all 4 styles, with a selector for the 6 couplets in `mockups/haal-cards/cards.js`, and switches for mood and place.

**Done when**
- [ ] Each canvas matches its mockup PNG in `out/`. Compare them on top of each other. Text position differs by 10px or less.
- [ ] All 6 couplets work in all styles. No clipping, no overlap, no wrapped verse.
- [ ] Persian letters join correctly. نیم‌فاصله and vowel marks are correct.
- [ ] A hard reload with an empty cache still uses the correct fonts.
- [ ] No console errors in Chrome and Safari.

**User checks:** the test page.

### Step 2: card screen, from the poem page

**Build**
- `views/partials/haal-composer.ejs` and `public/haal/composer.js`. Keep new logic out of `client.js`.
- Remove the moon «حالِ من» item from `couplet-actions.ejs`.
- The existing couplet share icon opens the card for that one couplet. Wire it in `initCoupletMenus`. It calls `HaalComposer.open(coupletData)`.
- A bottom sheet:
  - Large card preview. It must fit the screen with the buttons visible. The sheet must not scroll.
  - Style carousel. The selected card is fully visible. About 10% of the next card is visible. Swipe, arrows, and dots change the style. Do not show style names under the card.
  - Mood chips, one or none: دلتنگ، سرمست، حیران، رها، عاشق، آرام. Default: none. Title: «حال» with «(اختیاری)».
  - Place input, optional, max 30 characters, placeholder «مثلاً کافه‌ای در رشت». Default: empty. Title: «مکان» with «(اختیاری)».
  - Sheet title: «اشتراک‌گذاری».
  - Buttons «اشتراک‌گذاری» and «دانلود», each with its icon. These only send the image. They do not save to the profile.
- Remember the last style in `localStorage`. Never remember mood or place.
- Opening the sheet has a light animation. Respect `prefers-reduced-motion`.
- Events, only if `window.clarity` exists: `haal_card_opened`, `haal_card_shared`, `haal_card_downloaded`.

**Done when**
- [ ] A guest can open, edit, share, and download.
- [ ] The couplet share icon opens this card. It does not start multi-couplet selection.
- [ ] Escape, close button, and backdrop close the sheet. Focus returns to the menu button. The page behind does not scroll.
- [ ] The mobile keyboard does not hide the place input.

**User checks:** real iPhone and Android. Share needs HTTPS, so ask the user how to test (deploy or tunnel). Do not set up either without approval.

### Step 3: گنجینه and multi-couplet share

**Build**
- `favorites.ejs` (both places): the old «انتخاب برای «حال»» item becomes «اشتراک‌گذاری» with the share icon, and opens the card screen. Guests too. Remove the old toast flow.
- Poem share button: first ask «کل شعر» or «انتخاب ابیات». «کل شعر» then asks «متن» or «لینک». «انتخاب ابیات» starts the old multi-couplet selection flow.
- Do not change the old multi-couplet image share.
- Do not save the card to the profile. Remove the profile switch, the save-on-share request, and the guest signup toast.
- Leave the old profile «حال» API and data as they were. Do not use them in this share flow.
- Card signature still uses the username when the user is logged in and has one. A guest card shows `heyraan.com`.

**Done when**
- [ ] Favorites opens the same share card for guests and logged-in users.
- [ ] Poem share asks for the whole poem or selected couplets. Whole poem then asks for text or link. Selected couplets starts the old selection flow.
- [ ] Share and download do not create or update a profile «حال».

**User checks:** share one couplet from the poem page and from گنجینه. Then share several couplets from the poem share menu.

### Step 4: profile cards

Not part of this share release. Do not build it until the user asks.

The old profile «حال» stays unchanged.

### Step 5: polish and launch check

- Model check: one basic mobile check only. Do not test every device, theme, or edge case.
- User checks: real iPhone and Android, longest couplets, slow network, and share over HTTPS.
- Respect `prefers-reduced-motion`.
- Remove `public/haal/test.html` and unused code from the share-card work. Do not remove the old profile «حال» code.
- Add a short share-card section to `README.md`.
- Give the user a list of everything that needs a deploy. Do not deploy.

**Success measure:** share and download events divided by open events.

## 6. Release status

Steps 1 to 3 are built. Step 4 stays deferred. Step 5 cleanup is done: the temporary test page is removed, and the README has a share-card section.

Not deployed. Do not deploy until the user asks.

User checks still open:
- Real iPhone and Android
- Share over HTTPS
- Longest couplets
- Slow network
- Logged-in card signature with the username

Deploy these files:
- `server.js`
- `public/client.js`
- `public/styles.css`
- `views/poem.ejs`
- `views/favorites.ejs`
- `views/partials/haal-composer.ejs`
- `public/haal/card.js`
- `public/haal/composer.js`
- `public/haal/bg/noghte.jpg`
- `public/haal/bg/kashi.jpg`
- `public/haal/bg/mahtab.jpg`
- `public/haal/bg/poster.jpg`
- `public/fonts/haal/NotoNastaliq.ttf`
- `public/fonts/haal/Amiri-Bold.ttf`
- `public/fonts/haal/OFL-NotoNastaliqUrdu.txt`
- `public/fonts/haal/OFL-Amiri.txt`

`public/Ravi-VF.ttf` is already in the repo. Do not deploy `docs/`, `mockups/`, or a test page. No database change is required for this share release.
