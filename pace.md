# Pace: personal daily budget tracker (iPhone web app)

> **Agents: read this file first.** It explains how the app works so you can edit
> `index.html` (and `sw.js`) directly. Do not rebuild the app from scratch.

## Quick facts
- **Live app:** https://rudra1341.github.io/Pace/
- **Repo:** github.com/rudra1341/Pace (GitHub Pages, branch `main`, root folder)
- **Raw code:** https://raw.githubusercontent.com/rudra1341/Pace/main/index.html
- **Two files:** `index.html` (HTML, CSS and vanilla JS, the whole app) and `sw.js` (the offline helper).
  No framework, no build step.
- **Installed on iPhone** via Safari → Share → Add to Home Screen. `<html class="sa">` switches on
  standalone layout (fixed bottom sheets, floating + button, safe areas).
- **Owner:** Indian user, ₹ amounts with `en-IN` formatting, timezone Asia/Kolkata, banks with Kotak 811.
  Edits files from an iPhone using GitHub's web editor, so **always deliver the full updated `index.html`.**
- **Data** lives only in the phone's `localStorage` under the key `pace.v1`. Safari and the Home Screen
  app have separate storage.

## Rules for agents
1. Keep the app in one self-contained `index.html`. The only other file of ours is `sw.js`, because a
   service worker must be its own file. The only external files are:
   - Tabler icons webfont: `cdn.jsdelivr.net/npm/@tabler/icons-webfont@3`
   - pdf.js 3.11.174 and SheetJS 0.18.5 from cdnjs, loaded lazily only when a PDF or Excel file is uploaded
2. **Never break saved data.** If the data shape changes, add a step to `migrate()` guarded by `S.v`
   (currently `4`) and bump the version. `migrate()` also runs on restored backups.
3. Don't rename existing `data-act` values, the `pace.v1` key, or stored field names.
4. Keep the iOS fixes:
   - Inputs use a font size of at least 16px, so iOS doesn't zoom in.
   - Layout uses `env(safe-area-inset-*)`.
   - Native date inputs are hidden inside `.dc` labels, because the iOS date input overflows its box.
   - Swipe areas use `touch-action: pan-y`.
5. Follow the product rules below. They are the owner's decisions.
6. Add an entry to the Changelog at the bottom of this file, and bump `APP_VER` in `index.html` to match.
   The owner checks the version at the bottom of Settings to see whether an update has arrived.
7. Run the test checklist before handing over.

## Product rules (owner's decisions)
- **All debits from a statement count as spends**, including card bills, loans and transfers.
  The owner swipes right to turn one into a transfer (not spending, still out of the bank).
- **Kinds of entry.** Money out: spend, transfer, or "gave back" (returning someone's money).
  Money in: income, paid back, or "not mine" (holding someone's money).
  - **Income never changes the daily limit.** It only changes the bank balance.
  - **Paid back** reduces spending. Linked to a counted spend in the same month, it reduces that spend
    (its day and its category). Otherwise it adds to spending money from the day it arrives.
  - **Not mine** is kept out of "Your money". "Gave back" reduces what is held for that person.
    If the owner's own money goes below zero while holding someone's money, warn in coral.
- **Statement credits are added automatically as income, marked "to check"** (`rv`). The owner marks
  any that were paid back or not theirs. Nothing about money in changes limits unless marked paid back.
- **Entries added by hand are matched to statements**, so adding spends during the day and importing the
  statement the next day never doubles anything:
  - Same direction, exact amount, within 3 days: linked (`sb`), keeping the owner's name and category.
  - Spends with an amount close but not exact (within ₹10 or 3%): the owner is asked "Same spend?".
  - A hand-added entry that a statement covering its date doesn't contain shows "not in statement".
    "Paid in cash" entries are never expected in a statement and never touch the bank balance.
- **Bank balance:** the latest balance from a statement's balance column, or typed in by the owner,
  plus every entry after it. Shown as "Your money" (bank minus money held for others).
- **People:** names match when one is the first part of the other ("Priya" and "Priya Sharma").
- **Failed payments:** if a debit has a matching reversal credit within 6 days, both are dropped.
- **Daily limit is adaptive:** money left ÷ days left, recalculated every day.
- **Over or under for a day** is always judged against that day's own limit (adaptive, or the recovery
  plan's): in the Day view, calendar, week chart, streak and "Days over limit". Done by `overDay(st,i)`.
- **Usual daily limit** = (monthly budget − savings target) ÷ days in the month.
- **Recovery plan:** when over plan, offer next 3, 5, 7 or 10 days, or the rest of the month,
  to get back to the usual limit.
- **Savings:**
  - A monthly target is set aside first.
  - "Lock" lets the owner choose an amount to move out of spending money.
  - Shows a "Saved since" total and an optional goal with an estimated date.
- **After a statement upload,** open the month view of the latest month in that statement.
- **Backups:** remind the owner when there's no backup or the last one is over 7 days old.
- **Design:**
  - Colours come from CSS tokens, with light and dark mode.
  - Teal `#1D9E75` means good, coral `#D85A30` means over, amber `#BA7517` means warning.
  - Font weights 400 and 500 only. Sentence case. No emoji.
  - Smooth animations: ring fill, number count-up, bars, swipes, bottom sheets.
  - Explanations should be plain and simple.

## Data model (`S`, saved as JSON in `localStorage['pace.v1']`)
```js
S = {
  v: 4,                                  // data version, used by migrate()
  bud: {'0000-00': 15000, '2026-12': 20000},
                                         // budget per month; applies from that month onwards;
                                         // '0000-00' is the default
  tx: [{ id, date:'YYYY-MM-DD', name, cat, amt /* always positive */,
         on    /* spends: true = spend, false = transfer; other kinds: always true */,
         k     /* undefined = spend or transfer; 'ret' = gave back someone's money (out);
                  'in' = income, 'pb' = paid back, 'hold' = not mine (all money in) */,
         p     /* person, for pb / hold / ret */,  pf /* pb: id of the spend it pays back */,
         ow    /* spends: [{p:'Rahul', a:400}], people who owe the owner their share */,
         cash  /* 1 = paid in cash, never touches the bank */,
         rv    /* 1 = statement money-in still to check */,
         b     /* statement batch id (added by that statement) */,
         sb    /* hand-added entry matched to statement batch sb */,
         sk    /* 'date|amt|name' as it appeared in the statement, for duplicate checks */,
         oa    /* original amount before a "Same spend?" match changed it */,
         m     /* 1 = added by hand */,  c /* created, ms (for the balance) */ }],
  imp: [{ id, a:'from date', b:'to date', n:count, f:'file name', pa /* balance before, for undo */ }],
  bal: null | { amt, date, at /* ms */, src:'s' | 'm', b /* batch id when from a statement */ },
                                         // balance at the end of `date`; entries dated later, or on
                                         // `date` but created after `at`, are added to it
  lb: null | 'YYYY-MM-DD',               // last backup
  seen: ['date|amt|name'],               // old v3 cleared credits, still skipped on import
  rules: { 'Merchant name': 'Category' },   // "use this category for every X"
  plan: null | { ym:'YYYY-MM', a:startDay, e:endDay },   // active recovery plan
  sv: null | { t:monthlyTarget, g:goalAmount, gn:'goal name', from:'YYYY-MM' },
  locks: [{ id, ym, d /* applies from day d+1; 0 = whole month */, amt, on:'date locked' }]
}
```
Categories (`CATS`): Groceries, Food, Transport, Shopping, Bills, Fun, Health, Cash, plus `OTHER`.
Money-in entries use the `Received` category. `look(t)` gives the label, icon and colour for any entry.
Auto-categorising is done by keyword regex in `catOf()`.

## Core maths: `stats(ym)`
| Value | Meaning |
|---|---|
| `Bf` | Budget for the month, from `getB(ym)` |
| `T` | Savings target, from `tgt(ym)` |
| `Bs = Bf − T` | Spending budget |
| `base = Bs / D` | Usual daily limit |
| `B = Bs − (locks with d = 0)` | Spending budget after whole-month locks |
| `d[] / r[] / k[]` | Spends (minus linked paybacks, from `pbSplit()`), unlinked paybacks, and locks per day |
| `cs / cum / cr` | Running totals: spends / spends + locks / unlinked paybacks |

Formulas:
- `allow(i) = (B + cr[i-1] − cum[i-2]) / (D − i + 1)`: adaptive limit for day `i` (1-based)
- `left = Bs + rec − spent − lockN` and `ahead = left / daysLeft`
- `pace = spent / asOf`, `proj = spent + pace × daysLeft`, which gives `runOut` and `ranOut` days
- `avail` = spending money (`Bs` + unlinked paybacks − locks), and `saveProj = Bf + rec − proj`
- `overDay(st,i)`: day `i` spent more than `lim(st,i)`. Used everywhere a day is called over.
- `balInfo()`: `bank` (balance + entries since), `held` (money held for people), `mine = bank − held`
- `people()`: per person, `owe` (their shares − paybacks) and `hold` (held − given back)
- `planRaw(st,i,p) = (B + cr[i-1] − cum[i-2] − (D − p.e) × base) / (p.e − i + 1)`
- `lim(st,i)`: the plan limit if a plan is active, otherwise `allow(i)`
- `surplus(st,i)`: money at the start of day `i`, minus remaining days × `base`, rounded down to ₹10
- `lockInfo()`: today's start-of-day money `Rs`, days left `L`, maximum lockable amount `max`, and `sur`
- Saved in a closed month = `max(0, Bf + recT − total)`
- `jarTotal()` = sum of saved closed months since `sv.from`, plus this month's locks

## Statement import pipeline
1. `importFile(file, pw)` routes by file type:
   - **PDF:** `pdfLines` (pdf.js) → `fromLines`
   - **Excel:** SheetJS, choosing the sheet with the most rows → `fromRows`
   - **CSV / TXT:** `decode` → `csv` → `fromRows`
   - **Pasted text** (`importText`): with a header row → `fromRows`, otherwise `fromLines`
2. `fromRows`:
   - Finds the header row: one containing "date" plus withdrawal, debit or amount.
   - Maps columns, preferring the transaction date over the value date.
   - Reads debit and credit columns, or a single amount column with a Dr/Cr marker.
   - `order()` detects dd/mm vs mm/dd. `serial()` converts Excel date numbers exactly.
3. `fromLines` (PDF or headerless files):
   - A line starting with a date (`DRE` regex) begins a transaction.
   - Amounts must have 2 decimals.
   - The change in balance decides debit vs credit.
   - Lines without a date are added to the previous description.
4. Each output row is `{date, desc, amt (debit), cr (credit), bal}`, which goes to `addParsed`:
   - Reversal pairing using the `REV` regex
   - Duplicates: a multiset of `date|amt|name` keys from existing entries and their `sk`
   - Matching to hand-added entries (exact, then close amounts queued for `openNear()`)
   - New debits become spends; new credits become income marked `rv`
   - The balance after the latest row updates `S.bal` when it's newer or different
   - `niceName()` cleans UPI narrations into readable names
   - `removeImp(id)` undoes all of it, including links, changed amounts and the balance
5. Password-protected PDFs open `askPw()`.

## UI map
- **Header:** `#bl` (budget label), Add a statement (opens the file picker), Settings. Segmented control Day/Week/Month (`#pill`).
  Navigation row: previous, `#nl` label, `#tdy` "Back to today", next.
- **`render(d, q)`** draws `dayV()`, `weekV()`, `monthV()` or `onboard()` into `#view`.
  `d` is the slide direction (1, −1 or 0). `q` means quiet, with no animation.
- **`after(q)`** runs the animations (`.arc` ring, `[data-w]` widths, `.bar`, `.draw` path,
  `[data-n]` count-up), then `bindRows()` for swipeable rows and `initWF()` for the What-if card.
- **Month view, in order:**
  1. Summary card
  2. `covNote` (partial-statement note), then `reviewNote()` (money in to check)
  3. Metrics
  4. Outlook
  5. `recovery()`
  6. `balCard()` (Your money, people) and `savingsCard()`
  7. Spending-vs-limit chart (`cumChart`)
  8. Calendar heatmap
  9. Categories
  10. `whatIf()`
- **Day view (today)** also shows `reviewNote()`, `balCard()` and `bkNote()` (backup reminder).
- **Sheets:** `openSheet(html)` and `closeSheet()`. Builders:
  - **Scrolling:** while a sheet is open, `lockPage()` pins the page behind (`body` fixed at its scroll
    position) and `closeSheet()` → `unlockPage()` restores it, so scrolling a sheet on iPhone never moves the
    app behind. Each sheet is one scroll: never give a list inside a sheet its own scroll area.
  - **Navigation:** a sheet opened from Settings or People pushes onto `back` and shows a "‹ Settings" /
    "‹ People" link. `done()` returns to the previous sheet (keeping its scroll) or closes.
    `refresh()` redraws the view and the open list sheet (Settings, People, Savings), so removing several
    things in a row never closes the sheet. Openers that need this set `sheetName` first.
  - `openEntry(t, kind, fromReview)`: add or edit any entry. State lives in `E`; `drawEntry()`
    redraws it, `readEntry()` keeps typed values, `saveEntry()` saves. `pbCands()` suggests spends
    for a payback (top 3, then "Show more"). Paid back / Not mine / Gave back show only the person
    field. "Split with someone" stays folded until tapped. Save (and Delete) sit in a sticky `.sfoot`
    bar, so they're always on screen: put the main button of any long sheet there.
  - `openReview()`: money in to check. `openPeople()`. `openBal()`: type in the bank balance.
  - `openPaste()`: paste statement text (Settings). `openUp()` is no longer used. `openNear()`: the
    "Same spend?" question after an import.
  - `openSet()`
  - `openSv()`: savings settings
  - `openLock(def)` and `lkUpd()`: lock amount
  - `askPw()`
- **Smart input:** `parseQuick(text)` reads amounts, today / yesterday / weekday / "5 dec" and a name.
  `smart()` fills the form live.
- **Toasts:** `toast(msg, {l:'Undo', f:fn})`. The `coin()` animation plays when locking money.
- **Gestures:**
  - Swipe `#view` sideways: previous / next period
  - Swipe a row left: delete (with undo)
  - Swipe a row right: spend ↔ transfer (other kinds open the edit sheet)
  - Drag a sheet's handle down: close
  - The + button always stays on screen (the owner found hiding it confusing)
- **Clicks:** one delegated listener on `#pc` handles every `data-act` value:
  - Navigation: `seg prev next today day`
  - Entries: `edit add edir ekind epf ow-add ow-rm e-save del-edit dpick cat`
  - Money in and people: `review rv rv-all people bal-set bal-save bal-off`
  - Statements: `upm up paste paste-go rm-imp pw-go nm-yes nm-no`
  - Sheet navigation: `back`
  - Backup: `bk rs rs-go close`
  - Recovery plan: `plan plan-stop`
  - Savings: `lock lkset lock-go unlock sv-open sv-save sv-off`
  - Settings and setup: `set save-set sample start clear`

## Known limitations and ideas not built yet
- iOS doesn't let apps read SMS. The owner chose to keep adding entries and uploading statements by hand.
- **Pasting a copied file doesn't work on iPhone:** tested on the owner's iPhone, neither the paste box nor
  `navigator.clipboard.read()` receives a PDF copied with Share → Copy. Safari only gives web pages text
  and images. So the statement button opens the file picker, and pasting is for statement text only.
- **Instant updates:** iPhone resumes a Home Screen app without reloading it. `checkUpdate()` sends a HEAD
  request for the page when Pace comes back on screen and every 2 minutes (at most every 10 seconds); when
  the ETag changes, `applyUpdate()` saves view, day and scroll in `sessionStorage['pace.resume']` and reloads.
  It waits while a sheet is open or an input has focus, and runs when the sheet closes.
  Settings shows `Pace <APP_VER>, published <date>` (from the Last-Modified header) and "Check for updates".
  Every launch also calls `registration.update()` so a new `sw.js` is picked up.
- **Offline:** `sw.js` loads the latest page from the internet when online (waiting at most 3 seconds) and
  falls back to the saved copy offline, so a push shows up on the next open. It saves the icon font on first
  visit, and the PDF and Excel readers the first time they're used. The built-in browsers of some tools block service workers, so test it in Chrome.
- A credit card isn't handled separately: card spends and the card bill both count unless one is marked
  as a transfer.
- No month-to-month comparison chart yet.

## Test checklist
- [ ] Settings → Load sample data. Day, Week and Month all render. Swiping changes the period.
      Back to today works.
- [ ] + → type "450 swiggy yesterday": the amount, Food and Yesterday fill in. Save it.
      Type "2 pizzas 450 dominos": the amount is ₹450, not ₹2.
- [ ] Add a spend with "Paid for someone too?" (Rahul ₹400). Add money in → Paid back from Rahul: the spend
      is suggested and ticked; after saving it shows "₹400 paid back" and the day's total drops.
- [ ] Add money in → Not mine (Amit ₹5,000), then money out → Gave back (Amit ₹3,000). "Your money" leaves
      out the ₹2,000 still held. Spend more than your own money: the coral warning appears.
- [ ] A "Paid in cash" spend counts as spending but doesn't change the bank balance.
- [ ] Edit an entry. Delete it, then undo. Swipe right to switch a spend and a transfer.
- [ ] Upload a CSV, an Excel file and a PDF. Uploading again adds no duplicates.
      Undo on the import toast works.
- [ ] Add spends by hand, then import a statement with them: they're matched, not duplicated; a close
      amount asks "Same spend?"; the balance updates. Removing the statement in Settings undoes it all.
- [ ] Paste a copied statement file, and pasted rows of text. Junk text shows a message.
- [ ] Statement credits show "to check". Mark one as income, one as paid back, and "Mark all as income".
- [ ] Settings → Back up now saves a file. Restore from it after deleting all data. A non-backup file is refused.
- [ ] In Chrome: open, reload, stop the server, reload. Pace still opens, with icons.
- [ ] Add a big spend today: the recovery card appears. Choose a plan, then stop it.
- [ ] Set a savings target. Lock an amount (the slider preview updates). Unlock it. The goal date shows.
- [ ] With data saved, Settings → Replace with sample data asks for a second tap, and Undo brings the data back.
- [ ] Multi-step flows, the way the owner uses them, at iPhone width:
      remove two statements in a row (Settings stays open, scroll stays, Undo works);
      Settings → Savings / Balance / People → save or "‹ Settings" returns to Settings;
      Settings → People → edit or delete an entry → back in People, still with "‹ Settings";
      unlock two locks in a row; answer two "Same spend?" questions and check two money-in entries in a row;
      swipe-delete two entries in a row, then Undo.
- [ ] Entry sheets at 375×812: Save is on screen without scrolling, including Paid back with "Show more"
      expanded; Paid back shows one name field; a new spend fits on one screen.
- [ ] With the page scrolled down, open Settings and scroll it past its end with real scrolling (trackpad or
      the browser tool's scroll): the sheet scrolls to the end and the page behind doesn't move. Close it:
      the page is where it was. Same for a long "Check money in" list ("Mark all" stays in the bottom bar).
- [ ] Instant update: with Pace open on a month view and scrolled, publish a change (locally: edit index.html),
      then switch away and back. Pace reloads on the same view and scroll with "Pace was updated". With a sheet
      open it waits, and reloads when the sheet closes.
- [ ] On a day already over its limit, no "lock into savings" tip shows; the savings card's "ahead of plan"
      counts today's spending.
- [ ] Check light and dark mode at a narrow iPhone width. No horizontal overflow in sheets.

## Changelog
- **v1:** Day / Week / Month views. Adaptive daily limit. CSV, Excel and PDF import.
  Swipe gestures and animations.
- **v2:** Date fixes (Excel off-by-one in IST, value vs transaction date, dd/mm detection).
  Edit sheet. Merchant category rules. Statement list with remove and undo.
  Partial-statement notes. Budget per month.
- **v3 (`S.v = 3`):**
  - Recovery plan.
  - Every statement debit counts. Money received never auto-added. Failed-payment reversals removed.
  - Manual money received.
- **v3.1:** Smart text entry. Today / Yesterday / Pick date buttons. Inbox for picking money received
  from statements.
- **v3.2:**
  - "Back to today" button.
  - Simpler interactive What-if card.
  - Savings: monthly target, locks, "Saved since" total, goal with estimated date.
- **v3.3:** Lock sheet to choose the amount (input, slider and quick chips, with a preview of the new
  daily limit). The forecast says so when no spends are recorded yet.
- **v3.4:**
  - "Replace with sample data" needs a second tap and can be undone, so real data can't be wiped by mistake.
  - Smart entry picks the amount correctly: a number marked with ₹ / rs wins, otherwise the largest number.
  - Calendar, week chart, streak and "Days over limit" now use each day's own limit, matching the Day view.
    The week chart marks each day's limit.
- **v4.0 (`S.v = 4`):**
  - Money in has three kinds: income (never changes limits), paid back (reduces spending, linked to the
    spend), not mine (kept out of your money). Money out adds transfer and "gave back".
  - Bank balance from statements or typed in, shown as "Your money" with money held for others apart.
  - People list: who owes the owner, and whose money they're holding. Split a spend with "Paid for someone too?".
  - Statement credits are added as income to check, replacing the inbox. v3 received entries became income.
  - Entries added by hand are matched to statements, so importing the next day doesn't duplicate them.
    "Paid in cash" spends stay out of the bank balance.
  - Paste a copied statement file or text. Backup and restore, with a weekly reminder. Works offline (`sw.js`).
- **v4.1:**
  - Removing a statement or unlocking savings keeps the sheet open, with Undo. Sheets opened from Settings
    or People have a back link and return there after saving or deleting.
  - Paste button that reads the clipboard directly, with a clear message listing what the phone offered.
  - "Ahead of plan" and the lock suggestion count what's already spent today; no lock tip on a day that's over.
- **v4.2:**
  - Entry sheet redesign: Save always visible in a bar at the bottom, one person field for paid back /
    not mine / gave back, top 3 spend suggestions with "Show more", "Split with someone" folded away.
  - The statement button opens the file picker directly; pasting is for statement text (iPhone can't
    paste files into web apps).
  - The + button no longer hides when scrolling. Cleaner names for NEFT / IMPS entries.
- **v4.3:**
  - Scrolling a sheet no longer scrolls the app behind it (page is frozen while a sheet is open). Lists inside
    sheets no longer scroll separately; "Mark all as income" sits in the bottom bar.
  - New versions load on the next open when online; the saved copy is only used offline.
- **v4.4:** Instant updates: Pace checks for a new version whenever it comes back on screen and every 2 minutes,
  and reloads in place (same view and scroll), waiting while a sheet is open.
- **v4.5:** Version and publish date at the bottom of Settings, with "Check for updates". The offline helper is
  re-checked on every launch.
