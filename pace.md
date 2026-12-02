# Pace: personal daily budget tracker (iPhone web app)

> **Agents: read this file first.** It explains how the app works so you can edit
> `index.html` directly. Do not rebuild the app from scratch.

## Quick facts
- **Live app:** https://rudra1341.github.io/Pace/
- **Repo:** github.com/rudra1341/Pace (GitHub Pages, branch `main`, root folder)
- **Raw code:** https://raw.githubusercontent.com/rudra1341/Pace/main/index.html
- **Everything is in one file:** `index.html` (HTML, CSS and vanilla JS). No framework, no build step.
- **Installed on iPhone** via Safari → Share → Add to Home Screen. `<html class="sa">` switches on
  standalone layout (fixed bottom sheets, floating + button, safe areas).
- **Owner:** Indian user, ₹ amounts with `en-IN` formatting, timezone Asia/Kolkata, banks with Kotak 811.
  Edits files from an iPhone using GitHub's web editor, so **always deliver the full updated `index.html`.**
- **Data** lives only in the phone's `localStorage` under the key `pace.v1`. Safari and the Home Screen
  app have separate storage.

## Rules for agents
1. Keep it one self-contained `index.html`. The only external files are:
   - Tabler icons webfont: `cdn.jsdelivr.net/npm/@tabler/icons-webfont@3`
   - pdf.js 3.11.174 and SheetJS 0.18.5 from cdnjs, loaded lazily only when a PDF or Excel file is uploaded
2. **Never break saved data.** If the data shape changes, add a migration guarded by `S.v` (currently `3`)
   and bump the version.
3. Don't rename existing `data-act` values, the `pace.v1` key, or stored field names.
4. Keep the iOS fixes:
   - Inputs use a font size of at least 16px, so iOS doesn't zoom in.
   - Layout uses `env(safe-area-inset-*)`.
   - Native date inputs are hidden inside `.dc` labels, because the iOS date input overflows its box.
   - Swipe areas use `touch-action: pan-y`.
5. Follow the product rules below. They are the owner's decisions.
6. Add an entry to the Changelog at the bottom of this file.
7. Run the test checklist before handing over.

## Product rules (owner's decisions)
- **All debits from a statement count as spends**, including card bills, loans and transfers.
  The owner swipes right to stop counting one.
- **Money received is never added automatically from statements.** Credits go to `S.inbox`.
  The owner picks them under + → Received.
- **Failed payments:** if a debit has a matching reversal credit within 6 days, both are dropped.
- **Money received** (added by hand or picked from the inbox) increases that month's spending money and
  is spread over the remaining days.
- **Daily limit is adaptive:** money left ÷ days left, recalculated every day.
- **Usual daily limit** = (monthly budget − savings target) ÷ days in the month.
- **Recovery plan:** when over plan, offer next 3, 5, 7 or 10 days, or the rest of the month,
  to get back to the usual limit.
- **Savings:**
  - A monthly target is set aside first.
  - "Lock" lets the owner choose an amount to move out of spending money.
  - Shows a "Saved since" total and an optional goal with an estimated date.
- **After a statement upload,** open the month view of the latest month in that statement.
- **Design:**
  - Colours come from CSS tokens, with light and dark mode.
  - Teal `#1D9E75` means good, coral `#D85A30` means over, amber `#BA7517` means warning.
  - Font weights 400 and 500 only. Sentence case. No emoji.
  - Smooth animations: ring fill, number count-up, bars, swipes, bottom sheets.
  - Explanations should be plain and simple.

## Data model (`S`, saved as JSON in `localStorage['pace.v1']`)
```js
S = {
  v: 3,                                  // data version, used for migrations
  bud: {'0000-00': 15000, '2026-12': 20000},
                                         // budget per month; applies from that month onwards;
                                         // '0000-00' is the default
  tx: [{ id, date:'YYYY-MM-DD', name, cat, amt /* always positive */, on /* counted? */,
         k /* 'in' = money received */, b /* statement batch id */, m /* 1 = added by hand */ }],
  imp: [{ id, a:'from date', b:'to date', n:count, f:'file name' }],   // statement uploads
  inbox: [{ id, date, name, amt, key, b }],  // credits from statements waiting to be picked
  seen: ['date|amt|name'],                  // credit keys already added or cleared (capped at 3000)
  rules: { 'Merchant name': 'Category' },   // "use this category for every X"
  plan: null | { ym:'YYYY-MM', a:startDay, e:endDay },   // active recovery plan
  sv: null | { t:monthlyTarget, g:goalAmount, gn:'goal name', from:'YYYY-MM' },
  locks: [{ id, ym, d /* applies from day d+1; 0 = whole month */, amt, on:'date locked' }]
}
```
Categories (`CATS`): Groceries, Food, Transport, Shopping, Bills, Fun, Health, Cash, plus `OTHER`.
Received entries use the `Received` category. Auto-categorising is done by keyword regex in `catOf()`.

## Core maths: `stats(ym)`
| Value | Meaning |
|---|---|
| `Bf` | Budget for the month, from `getB(ym)` |
| `T` | Savings target, from `tgt(ym)` |
| `Bs = Bf − T` | Spending budget |
| `base = Bs / D` | Usual daily limit |
| `B = Bs − (locks with d = 0)` | Spending budget after whole-month locks |
| `d[] / r[] / k[]` | Spends, money received and locks per day |
| `cs / cum / cr` | Running totals: spends / spends + locks / money received |

Formulas:
- `allow(i) = (B + cr[i-1] − cum[i-2]) / (D − i + 1)`: adaptive limit for day `i` (1-based)
- `left = Bs + rec − spent − lockN` and `ahead = left / daysLeft`
- `pace = spent / asOf`, `proj = spent + pace × daysLeft`, which gives `runOut` and `ranOut` days
- `avail` = spending money (`Bs` + money received − locks), and `saveProj = Bf + rec − proj`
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
4. Each output row is `{date, desc, amt (debit), cr (credit)}`, which goes to `addParsed`:
   - Reversal pairing using the `REV` regex
   - Credits go to the inbox
   - Debits go to `tx`, deduplicated as a multiset on `date|amt|name`
   - `niceName()` cleans UPI narrations into readable names
5. Password-protected PDFs open `askPw()`.

## UI map
- **Header:** `#bl` (budget label), Upload, Settings. Segmented control Day/Week/Month (`#pill`).
  Navigation row: previous, `#nl` label, `#tdy` "Back to today", next.
- **`render(d, q)`** draws `dayV()`, `weekV()`, `monthV()` or `onboard()` into `#view`.
  `d` is the slide direction (1, −1 or 0). `q` means quiet, with no animation.
- **`after(q)`** runs the animations (`.arc` ring, `[data-w]` widths, `.bar`, `.draw` path,
  `[data-n]` count-up), then `bindRows()` for swipeable rows and `initWF()` for the What-if card.
- **Month view, in order:**
  1. Summary card
  2. `covNote` (partial-statement note)
  3. Metrics
  4. Outlook
  5. `recovery()`
  6. `savingsCard()`
  7. Spending-vs-limit chart (`cumChart`)
  8. Calendar heatmap
  9. Categories
  10. `whatIf()`
- **Sheets:** `openSheet(html)` and `closeSheet()`. Builders:
  - `openAdd(type, keep)`: Spent / Received, with the inbox picker for Received
  - `openEdit(t)`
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
  - Swipe a row right: count / stop counting
  - Drag a sheet's handle down: close
  - The + button hides while scrolling down
- **Clicks:** one delegated listener on `#pc` handles every `data-act` value:
  - Navigation: `seg prev next today day`
  - Entries: `edit add addtype save-add save-edit del-edit dpick cat`
  - Statements and money received: `up up-recv pick-in add-in clear-in rm-imp pw-go`
  - Recovery plan: `plan plan-stop`
  - Savings: `lock lkset lock-go unlock sv-open sv-save sv-off`
  - Settings and setup: `set save-set sample start clear`

## Known limitations and ideas not built yet
- iOS doesn't let apps read SMS or other apps' notifications. A Kotak SMS sync through an iPhone
  Shortcuts automation was discussed but not built. It needs sample Kotak SMS texts first.
- No backup / export / restore yet. Recommended next feature.
- No month-to-month comparison chart yet.
- The inbox keeps the newest 300 credits and shows 40.

## Test checklist
- [ ] Settings → Load sample data. Day, Week and Month all render. Swiping changes the period.
      Back to today works.
- [ ] + → type "450 swiggy yesterday": the amount, Food and Yesterday fill in. Save it.
- [ ] Add money received. Edit an entry. Delete it, then undo. Swipe right to stop counting it.
- [ ] Upload a CSV, an Excel file and a PDF. Uploading again adds no duplicates.
      Undo on the import toast works.
- [ ] Add a big spend today: the recovery card appears. Choose a plan, then stop it.
- [ ] Set a savings target. Lock an amount (the slider preview updates). Unlock it. The goal date shows.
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
