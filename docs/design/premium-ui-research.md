# Premium UI research and brand directions

> Status: research for P1 (brand freeze). Written 9 Dec 2026; web sources read on 8 Dec 2026.
> **Decision, 9 Dec 2026:** the owner reviewed the six directions as HTML mock-ups and chose **Greenhouse with a glass floating layer**. Section 6.8 records the decision, the glass research behind it (read on 9 Dec 2026) and the material specification. Sections 1 to 6.7 are kept as written, with the superseded recommendation marked.
> Scope: customer, courier and merchant apps (Flutter 3.50.2) and the admin panel. Research and writing only; no app or package code was changed.
> This is not legal advice. Items marked **COUNSEL** need a US lawyer before launch.

## How to read this report

- **[V]** means the source page was opened and read on 8 Dec 2026.
- **[S]** means a secondary source was read (law-firm summary, trade press, third-party blog).
- **[U]** means unverified: from memory, a search snippet, or a page that blocked access. Every [U] item is repeated in section 9.
- Screen-level layout details of competitor apps (exact anatomy of a menu page or checkout) are almost all [U]. No company publishes them, and DoorDash, Medium and several help centres returned HTTP 403. They must be confirmed in the hands-on audit that P1 already plans.
- Sizes, timings and budgets marked "recommendation" are ours, not benchmark findings.

## Contents

1. Summary
2. Benchmark findings per screen
3. What premium is made of
4. Premium principles for this product
5. US constraints that shape the UI
6. Six brand and visual directions
7. Flutter implementation notes and packages
8. Brand interview questions for the client
9. Not verified
10. Sources

---

## 1. Summary

1. **In the US in 2026, price honesty is the strongest premium signal available.** Unexpected fees would stop 54% of surveyed shoppers [V]. The FTC's orders against Grubhub and Instacart define what "clear" means: fee disclosures must be unavoidable, not behind a tap or an info icon, and in the same language as the claim [V]. No delivery app in Baymard's 2026 benchmark rated above mediocre [V]. A calm, itemised, never-jumping total is where this product can visibly beat the incumbents.
2. **The leaders have converged on item-first universal search** across verticals (DoorDash 2023, Wolt January 2026, Uber April 2026) [V]. For six verticals, the home should be a quiet service picker plus one search that returns dishes, products and services, not six separate store lists.
3. **Premium is restraint plus a few crafted moments.** One accent on tinted neutrals, numerals as heroes, continuous corners, spring motion that can be interrupted, haptics matched to motion, and a small set of hero objects (service tiles, the order tracker, the voucher) that get the animation budget. Apple's own guidance puts brand colour in content, not in navigation chrome [V].
4. **Do not build on Liquid Glass refraction in Flutter yet.** (Still holds after the decision: the chosen glass is this brand-owned frosted material, specified in 6.8.) Official support is unmerged and the leading package is a pre-release behind a preview engine flag [V]. Design a brand-owned "frosted" material from stable APIs (bounded blur, tint, hairline, soft shadow) with an opaque fallback. Linear did the same in native code [V].
5. **Most premium effects are safe on mid-range Android; live blur is the exception.** Superellipse corners, hero and container transitions, springs, small shaders, Rive, skeletons and haptics are safe. Backdrop blur must be budgeted (two or three small regions, never over the map). No published benchmark exists for the target phones, so every verdict needs a profiling pass [V that none exists].
6. **Six directions are specified in section 6**, each with a contrast-checked palette (120 pairs, all pass WCAG AA), type pairing, icons, imagery, motion and voice, ready to become token sets: Hearth, Greenhouse, Supper Club, Relay, Jamboree and Folio.
7. **Decision: Greenhouse, in glass (section 6.8).** The owner chose it on 9 Dec 2026 after seeing all six. The original recommendation, now superseded, was: build Hearth and Relay first as Widgetbook previews. They sit at opposite ends of the main choice the client has to make (warm and culinary versus cool and precise), both work across all six verticals and all three apps, and both use fonts whose tabular figures are confirmed. Supper Club is the strongest "luxury" statement and should be the third if time allows.

---

## 2. Benchmark findings per screen

Apps studied: DoorDash, Uber Eats, Grubhub, Instacart, Gopuff, Deliveroo, Wolt, foodpanda, talabat, Swiggy, Zomato; plus Blinkit and Zepto for grocery, Uber Courier, Lalamove and Roadie for parcels, Toast, Square and Fresh for kitchen displays. Each screen lists what the best do, what separates premium from generic, the complaints, and what we should build.

### 2.0 Direction of travel, 2023 to 2026

| App | Date | Change | Tag |
| :--- | :--- | :--- | :--- |
| Wolt | Jan 2026 | One floating "Search & Browse" button replaces tabs; universal search grouped by item; product-first category pages; basket always at the thumb; promos moved to an activity hub | [V] |
| Uber / Uber Eats | Apr 2026 | "One Search" returns places, food and items together; four-item bottom bar | [V] |
| DoorDash | Jun 2023, Sep 2025 | Universal item search and multiple open carts (2023); "Going Out" in-store offers and reservations, menu smart tags (2025) | [V] |
| Instacart | Oct 2025, Jan 2026 | One-tap replacement approval; ripeness "Preference Picker" saved for next time | [V] |
| Grubhub | Aug 2024 | Offer carousels, wallet, cart add-ons, iOS Live Activity, self-service "order not received" | [V] |
| foodpanda | Apr 2021 | Service-picker home, the closest published precedent for a six-tile home. No later redesign found | [V] |
| Zomato, talabat, Swiggy | n/a | No 2025 or 2026 consumer redesign found | [U] |

### 2.1 Home with service tiles, and search

**What the best do**
- **Wolt:** one entry point to every vertical including packages; basket always visible at the bottom; profile top-left; promotions parked in an activity hub so they do not crowd content; search results show dishes and products with photos, grouped by venue type [V].
- **foodpanda:** home is a service picker (delivery, pick-up, shops, own stores) with restaurants and promos below [V]. Tiles of unequal size, the main vertical larger [U].
- **Uber:** service entries on top, one search bar for everything, then imagery and offers [V].
- **DoorDash:** several carts can stay open at once (a weekly grocery cart and tonight's dinner) [V]. Our "one cart per store" rule already allows this; the home must show open carts.
- **Baymard:** a home-level "order again" row tested well and its absence was criticised; 55% of US shoppers ordered within 15 minutes of deciding they wanted food [V].

**Premium versus generic**
- One calm entry per vertical and a home that is mostly content. A home stacked with banner carousels reads as a coupon app.
- Search that understands intent across verticals and answers with items, not a list of store names.
- Reorder and open carts on the first screen.

**Complaints**
- No route to past orders from home; weak wayfinding one level deep; no dietary path [V]. Closed stores still listed; ads pushing personal shortcuts out of view [V, S].

**Build this**
- Address row, then one search field, then a six-tile service grid sent by the server per zone (already in the plan), with two large tiles for the zone's main verticals and four compact ones. Then "Order again", open carts, and at most one promotional slot.
- Each tile is a small crafted object: its own icon, a tint from the direction's vertical palette, a pressed state with spring scale and a light haptic.
- Fee and ETA on every store card (Grubhub-order standard, section 5).

### 2.2 Restaurant page, menu, and the item customisation sheet

**What the best do**
- **Wolt's bottom sheet is the best documented component in the category** [V]: top bar, optional hero image, large title, scrolling content, and a sticky action bar over a soft gradient that hints at more content. On scroll the large title hands off into the top bar as one element in two states. Multi-page sheets slide only 30% of the width and animate their height. It is published as the Flutter package `wolt_modal_sheet` (0.12.0, 27 Oct 2026, publisher wolt.com [V]; licence not read).
- **DoorDash:** menu smart tags (vegetarian, high-protein) and short dish videos [V].
- **Common anatomy [U]:** collapsing hero photo; info row with rating, ETA, fee and minimum; sticky category tabs with scroll-spy; item rows with a square photo and an add button; a sheet with modifier groups labelled "Required" or "Optional" plus the rule ("Choose 1"), a live total on the add button, and a floating cart bar after the first add.

**Premium versus generic**
- The price on the button is always true, and price deltas show beside each option. Extra charges for customisation would stop 38% of shoppers [V].
- All modifiers on one scrolling sheet. Sub-pages cause missed options (Baymard guideline) [U].
- Choreographed sheet motion instead of a default modal.
- Editing from the cart reopens the same sheet with choices intact. A tested flow that forced delete-and-rebuild failed [V].

**Complaints**
- Customisation and allergens not described; Back wiping a half-built item; menu prices above in-store prices without a label [V].

**Build this**
- Adopt the Wolt sheet anatomy as our `ItemSheet` component (evaluate `wolt_modal_sheet` against building it in the design system).
- Required groups show a state chip that flips to a tick when satisfied; tapping a disabled add button scrolls to the first open group.
- Allergen and diet tags (nine major US allergens) on the row and in the sheet, never colour-only.
- Shared-element transition from item photo to sheet hero.

### 2.3 Cart and checkout, with the all-in breakdown and tip selector

**What the best do**
- **Wolt's staged disclosure** for a charge that needs explaining (weighed items and card holds): a snackbar on first add, a note on the item, an info screen, and a labelled line at checkout. Its finding: frequent users read price lines and ignore content behind an info icon [V].
- **Baymard:** show percent and dollars together on every tip option; a two-step scheduler (date, then time) beat long lists, wheels and drop-downs [V].
- **Blinkit:** explains in place why the delivery fee changed [S].
- **Anti-reference:** paid "priority delivery" that dispatch cannot guarantee drew a lawsuit against Uber Eats in July 2026 [V].

**Premium versus generic**
- The total is knowable early and never jumps. An estimated all-in total sits in the cart before checkout.
- Every fee has a plain name and a one-line reason on the surface.
- One-screen checkout where each section edits in a sheet, so the page is never lost.
- Honest tip defaults, no guilt copy.

**Complaints**
- Hidden fees are 12% of negative reviews in one 2026 roundup, tip pressure 3%, unclear subscriptions 6% [S]. India's quick-commerce apps were called out for pre-added items and sticky tips [V].

**Build this**
- Fee lines, each on its own row, visible without a tap: Subtotal, Delivery fee, Service fee (with what it pays for), Small-order fee (with the threshold and how far away it is), Estimated tax, Tip, Total. Tabular figures; the total row is the most prominent price on the screen.
- Tip selector: four pills showing both figures (for example "15% · $4.20"), one at 10% or higher, plus Custom and No tip; a line directly under it: "100% of your tip goes to your courier". No pre-selection until counsel agrees (section 5).
- Pay button carries the total. Apple Pay or Google Pay as the first option.
- Numbers animate with a short digit roll when the total changes, and a one-line reason appears next to the line that changed.

### 2.4 Live order tracking with a map, and order status

**What the best do**
- **Uber's Live Activities write-up is the best public reference** [V]: rank the information (time to arrival first, identity second, progress last); reserve the last 20% of the bar for the final two minutes; make sure the arrival time cannot be mistaken for the clock; push updates from the server because background updates went stale; drive the layout from the server.
- **Uber Eats:** five-step status with an illustration per stage, a "latest arrival by" time, and plain explanations when something is delayed [V]. Grocery tracking shows items ticking off as found [V].
- **DoorDash:** an arrival window rather than a single minute [V].
- **Flighty (Apple Design Award):** borrows the airport departure board, one line per flight, and designs the offline state [V].
- **Android 16 Live Updates:** standard templates only, a status chip of up to 7 characters, delivery tracking named as an appropriate use [V].
- **Just Eat Takeaway:** ETA and status at the top because most people check once and put the phone down [U].

**Premium versus generic**
- ETA is the headline; the map supports it. Honest ranges. Statuses as human sentences. A courier marker that glides along the road instead of jumping. A lock-screen surface on both platforms.

**Complaints**
- ETA inaccuracy is 18% of negative reviews; a climbing estimate angers people more than a long one. Missing or wrong items 22%; chatbot loops 15% [S].

**Build this**
- Map on top with a muted custom style; a sheet with a large arrival window, one status sentence, a segmented progress bar, then the courier card (first name, photo, vehicle, call and chat).
- One Rive status illustration driven by order state (section 7).
- iOS Live Activity and Android Live Update in P6, as planned, designed now with the tracker so the same ranking holds.
- A delay banner that states the reason before the customer asks.

### 2.5 Grocery aisle and product card, with substitution choice

**What the best do**
- **Baymard:** the add button becomes a quantity stepper in place; items already in the cart are marked in the list; every list item keeps an add control [V].
- **Substitutions:** 76% of testers struggled with per-item setup. What worked was one cart-level rule with per-item overrides, and asking per item only for low-stock items [V].
- **Instacart:** three options per item (best match, a specific item, refund) [V]; since October 2025 the shopper scans up to three alternatives and the customer approves in one tap [V]; a ripeness picker is remembered and confirmed by photo [V]. Its partner docs show a "Review changes" summary and paired original and replacement with Approve and Refund [V].
- **Uber Eats:** green ticks as items are found; approve, reject or ask for another until the order is ready [V].
- **Wolt:** weighed items carry a note that final weight and price may vary [V].

**Premium versus generic**
- Ask once at cart level with a sensible default. Approval is one tap from a notification with the original and replacement side by side, the price difference, and what happens if you do not answer (our rule: the stated preference applies after 3 minutes).
- Shopping progress visible item by item.

**Complaints**
- Tedious per-item setup; silent defaults; weighed-item price changes discovered at checkout [V].

**Build this**
- Product card: photo on a consistent neutral background, name, pack size and unit price, price in tabular figures, stepper in place, an in-cart mark.
- Substitution: a cart-level default ("Best match", "Refund", "Ask me") with an override chip on each line; the plan's four options map onto this.
- Hold explanation staged the Wolt way: first add, cart line ("Card held for $X; you pay only for what is picked"), and checkout.

### 2.6 Parcel booking, and the dine-in deal voucher

**Parcel: what the best do**
- **Size by analogy, not by tape measure:** Uber Courier uses "fits in a backpack" and "fits in a mid-size car trunk" with 15 lb and 30 lb limits [V]; Lalamove uses a vehicle ladder [V]; Roadie uses vehicle fit [V].
- **Wolt:** publishes limits on one screen; only the sender needs an account; the recipient gets an SMS tracking link; a handover PIN; a stated liability cap [V].
- **Lalamove:** names every surcharge and publishes photo standards for proof of delivery [V].
- **Uber:** prohibited items are confirmed inside the flow; no insurance and a low value cap [V, U for the $100 figure].

**Parcel: complaints**
- No protection when a parcel goes missing; senders charged in full when a courier refuses, with the rule buried in terms [V for the rules, U for the incidents].

**Parcel: build this**
- Three or four size tiles with an illustration and one line each, exact limits under the selected tile.
- A fixed quote card with a line-by-line breakdown.
- Prohibited items as an icon grid of the top categories with a required checkbox and a link to the full list.
- Declared value with the cap stated in the flow. Selling extra cover needs **COUNSEL**.
- A "what happens if" block on the review screen: courier refuses, recipient absent, cancellation.
- Recipient: name and mobile only; a no-login tracking page with a handover code.

**Dine-in voucher: what exists**
- Two models dominate: staff enter a merchant PIN on the customer's phone (Dineout's older flow, The Entertainer) [V], or the discount is applied by paying the bill in-app (Dineout, Zomato) [V, U]. The second does not fit us: our vouchers are free and the bill is paid at the restaurant.
- **Nobody publishes a rotating-QR voucher flow for dining.** The right references are Google Wallet rotating barcodes (a time-based one-time code, about a minute per period, validated against the clock) [V] and Ticketmaster's refreshing ticket barcode [V].
- Staff training and connectivity are the weak points [U].

**Dine-in voucher: build this**
- Voucher card: restaurant and deal headline; a large QR on white even in dark mode; a ring showing time to the next refresh; a short backup code; three plain terms lines (valid days and hours, party size, "show before ordering"). Screen brightness raised while open.
- Staff scanner (merchant app redeem mode): a full-screen result in under a second. Green with deal and time; amber for "already redeemed at 7:42 pm"; red for expired or wrong venue. Each has an icon, one line of what to do, a sound and a haptic.
- Manual code entry and offline validation as fallbacks.
- This screen is a brand moment: the voucher is one of the hero objects.

### 2.7 Courier offer card and active-job screen

**What the best do**
- **Wolt:** each offer shows venue, pickup and drop-off, distance and expected earnings as a floor that tips can only raise; 30 to 60 seconds to accept; no penalty for rejecting, stated in writing; swipe to start; hand-off to the courier's own maps app [V].
- **Instacart:** platform pay, tip and total as three separate figures [V].
- **Uber (Sept 2024):** satellite view of pickup and drop-off, on-device trip recording, rider PIN [V].
- **Deliveroo:** requirement tags (ID check, stack) just above the accept button [U].
- **Proof of delivery (Uber):** PIN is the most fraud-resistant; photo for leave-at-door; ID scan for restricted goods [V].

**Complaints**
- Human Rights Watch (May 2025): opaque pay, acceptance-rate pressure, fear of deactivation [V]. A 2025 redesign that added taps to reach basic information [V]. Offers vanishing after acceptance, so workers screenshot them [U].

**Build this**
- Offer card as a bottom sheet over the map, thumb-reachable. Order of information: guaranteed pay (largest), tip shown separately, total, estimated time, routed distance including the drive to pickup, pickup name and address, drop-off area, stop count, requirement tags. This also satisfies New York City, Seattle and Colorado (section 5).
- A depleting timer ring with sound and haptic at start and near the end; at least 60 seconds, longer where the city requires it. Decline is separate, smaller and far from accept.
- Accept by press-and-hold or slide, with a tap alternative (WCAG 2.5.7). Control at least 56 to 64 px tall (recommendation).
- The accepted offer stays in the job record with a line-by-line payout.
- One primary action per step ("Arrived", "Picked up", "Delivered") on a stop timeline.
- Dark theme by default at night, high contrast in sunlight, a safety sheet one tap from every active-job screen.
- Never hide job details as a penalty.

### 2.8 Merchant kitchen display

**What the best do**
- **Toast, Square, Fresh:** a shared colour language of green, yellow, red timers with operator-set thresholds; item-level bump and ticket-level clear; recall always one tap away; all-day counts; text sizes up to extra large; 4 to 10 columns [V]. Toast gives allergy modifiers their own colour and keeps working offline [V].
- **Uber Eats Orders:** a new order flashes the whole screen with a sound; a separate sound when the courier arrives [V].
- **Wolt Merchant:** a suggested prep time adjusted before accepting; kanban columns; reject needs a reason; auto-reject after 3 minutes [V].

**Complaints**
- "Tablet hell": several tablets with competing alerts [U]. A missed alert plus a short accept window is a lost sale [V for the window]. No vendor page describes an alert that repeats until acknowledged.

**Build this**
- New order: full-screen flash and a loud sound that repeats and escalates until touched (the plan already sets repeat alerts at 1 and 3 minutes and a 5-minute limit), with a visible countdown.
- Ticket anatomy: coloured header band with a very large short order number, an order-type tag, a timer; quantity in a fixed left column; modifiers indented in a contrasting weight; removals and allergies in a distinct colour with an icon; customer note boxed; courier ETA in the footer.
- Accept sheet with a preselected prep time and plus and minus 5-minute steppers.
- Knuckle-sized targets (64 px or more, recommendation), a "wall-mounted" text preset, dark by default to cut glare, no thin weights, an unmistakable offline banner.
- The kitchen display keeps the brand's type and neutrals but drops decoration. Status colours are shared across all six directions.

---

## 3. What premium is made of

### 3.1 Typography

- **Scale.** Apple's default text styles (size/leading in pt): Large Title 34/41, Title 1 28/34, Title 2 22/28, Title 3 20/25, Body 17/22, Callout 16/21, Subhead 15/20, Footnote 13/18, Caption 12/16; minimum 11 [V]. Material: Display 57 to 36, Headline 32 to 24, Title 22 to 14, Body 16/24, 14/20, 12/16, Label 14 to 11; Google's own guidance is that a product rarely needs all fifteen [V].
- **Tracking is a table, not a value.** Apple opens small text (+6 at 11 pt), tightens mid sizes (-26 at 17 pt) and relaxes display sizes [V]. A brand font needs its own table in the tokens.
- **Weights.** Avoid thin and light; use regular, medium, semibold, bold [V].
- **Numerals.** Tabular lining figures wherever digits align or change in place (prices, totals, timers, ETAs); proportional figures in running text [U, standard practice]. Fonts without tabular figures are disqualified for body use.
- **Roles.** Apple suggests a custom font for headlines and the quiet face for body [V]. Each direction pairs one expressive display face with one text face.

### 3.2 Spacing, density, radii

- 4 dp base with an 8 dp rhythm [U]. Group with space first, then containers, then lines [V].
- Touch targets 44 pt (iOS) and 48 dp (Android) by default; never under 24 px (WCAG 2.5.8) [V for WCAG, U for platform figures].
- **Continuous corners.** A plain rounded rectangle has a curvature jump where edge meets arc; a continuous corner ramps it. Figma's smoothing matches iOS at 60% [V]. Flutter has `RoundedSuperellipseBorder` built in since 3.32 [V].
- **Concentric radii.** Inner radius equals outer radius minus padding [U, geometry]. Material's corner tokens: 4, 8, 12, 16, 20, 28, 32, 48, full [V].
- Density differs by app: customer generous, courier large and sparse, merchant dense but large-type.

### 3.3 Colour

- Brand colour on primary actions and status only; brand expression belongs in the content layer (Apple Branding guidance, updated 9 Sep 2026) [V].
- One accent on a neutral base, colour carrying meaning (Robinhood's published identity) [V].
- Tinted neutrals: greys with a trace of the brand hue [U, practice].
- Design ramps in OKLCH so lightness is perceptual and contrast is predictable; export sRGB to Flutter [V].
- Contrast: 4.5:1 minimum, aim for 7:1 on small text [V].
- Dark mode is not an inversion: a dimmer base and a lighter elevated surface; slightly darken white image backgrounds; follow the system, no in-app toggle [V].

### 3.4 Food photography standards

- **DoorDash [U, pages blocked]:** 16:9, at least 1400 x 800 px, no text, borders, watermarks or people; subject centred so it survives a square crop.
- **Uber Eats [V]:** indirect natural light, no harsh sun or fluorescent light; plates and bowls from above, tall items at about 45 degrees; cut sandwiches to show the inside; frame wide enough to show the portion; retail items on clean white, single centred item.
- **For our merchant app:** one master ratio (16:9 with a safe centre square), a floor near 1400 x 800, automatic rejection of text and borders, angle and light tips by dish type, crop and review built into the upload flow. Mixed-quality photos are the fastest way to look cheap, so each direction also defines a tinted placeholder for items without a photo.

### 3.5 Iconography and illustration

- One stroke weight per size across the set; icon weight matched to adjacent text; optical sizes instead of scaling one drawing; filled for selected, outline for unselected [V, from Apple and Google icon guidance].
- Always an accessibility label; do not mix text and symbols in one toolbar group [V].
- Put the craft budget into a few hero objects. Airbnb spent about two years on its icon set and keeps the rest plain [V]. Ours are the six service tiles, the order tracker and the voucher.
- State-driven character or status animation (Duolingo drives Rive state machines at runtime) [V].

### 3.6 Motion and timing

- Purposeful, brief, reversible the way it came, never blocking input, never the only signal [V].
- **Durations:** about 100 ms for simple feedback, 200 to 300 ms for a sheet, up to 400 ms for long travel; 500 ms starts to drag; enter slightly longer than exit; no linear easing [V].
- **Apple springs:** default 0.5 s, bounce 0 (critically damped); "snappy" adds bounce 0.15 [V]; about 0.3 only for playful moments [U].
- **Material springs (damping ratio / stiffness):** standard spatial 0.9/1400 fast, 0.9/700 default, 0.9/300 slow; expressive spatial 0.6/800, 0.8/380, 0.8/200; effects (colour, opacity) 1.0/3800, 1.0/1600, 1.0/800 and never overshoot [V].
- **Material easing:** standard cubic-bezier(0.2, 0, 0, 1); emphasized decelerate (0.05, 0.7, 0.1, 1); emphasized accelerate (0.3, 0, 0.8, 0.15) [V].
- Shared-element transitions for item card to item sheet and cart bar to cart [V that both platforms now push this].

### 3.7 Haptics

- Use system patterns for their meaning; pair with visuals and sound; do not overuse; keep them optional [V].
- Android: prefer crisp to buzzy, and none over buzzy; strength scales with importance and inversely with frequency [V].
- **Map for this product (recommendation):** selection tick on steppers and option pickers; light impact on add to cart; success on order placed and delivered; warning or error on payment failure; nothing on scroll or navigation. Courier and merchant alerts are stronger and paired with sound.

### 3.8 Loading, empty, error, dark mode

- 0.1 s feels instant; up to 1 s keeps flow; beyond 10 s needs progress and cancel [V].
- Under 1 s show nothing; 2 to 10 s a skeleton that mirrors the final layout; a skeleton that flashes or does not match looks broken [V].
- Empty states: explain why, one illustration, one sentence, one action; never hide a tab [V for the tab rule].
- Errors: what happened, what to do next, keep the input, offer retry, never a raw code. The plan's stable error codes map to this.

### 3.9 Current platform design languages

**Apple: Liquid Glass (iOS 26, refined in iOS 27)**
- Glass belongs to the functional layer (controls and navigation floating above content), never the content layer; use it sparingly on custom controls [V].
- Tab bars float, hold navigation only, five or fewer, and can carry an accessory; an active-order pill is the native place for a live order [V].
- Sheets have larger radii and are inset at half height; remove custom sheet backgrounds [V].
- iOS 27 (June 2026) refined legibility and added a user slider from very clear to fully tinted, so no layout may depend on a given translucency [S, MacRumors].
- Third-party brands express themselves through voice, a sparing accent, a headline font, content, and the app icon [V].
- Two 2026 Apple Design Award winners were cited for adopting Liquid Glass well [V].

**Google: Material 3 Expressive**
- Springs replace duration-and-easing as the default; extended corner scale and morphing shapes; emphasized type; button groups, floating toolbars, split buttons, wavy progress [V]. Stable in Compose Material 3 1.5.0 on 18 Nov 2026 [V].
- Google's research (46 studies, 18,000 participants) found expressive designs preferred and key elements found up to four times faster, with the caveat that breaking familiar patterns hurt usability [V, Google's own research].
- Android 17 mainly adds system blur [V, U in parts].

**How cross-platform brands split the work**
- Spotify aims for cohesion, not sameness: shared tokens, anatomy, variants and accessibility requirements; platform-specific interaction details and density [V].
- Pattern: the brand owns tokens, type, icons, illustration, content and voice. The platform owns navigation structure, gestures, system sheets, the haptic vocabulary, text scaling and accessibility settings.

### 3.10 Anti-patterns that make an app look cheap or templated

1. Brand colour on everything at once: bars, buttons, icons and links.
2. Several tinted buttons in one area, so nothing is primary.
3. Glass on content: glass cards, glass list rows, glass on glass.
4. Default Material widgets with a recoloured theme; Android patterns on iPhone and the reverse.
5. A logo on every screen and a branded splash that delays launch.
6. Circular-arc corners with mismatched nested radii; one radius at every size.
7. Pure grey neutrals; dark mode made by inverting the light theme.
8. Proportional digits in prices and timers that jitter as they change.
9. Thin weights, more than two families, all-caps section headers.
10. Linear easing, transitions over 500 ms, animations that block input, bounce on everything.
11. Buzzy or constant vibration; the same haptic for success and failure.
12. A spinner for every wait; skeletons that flash or do not match the loaded layout.
13. Mixed icon sets and stroke weights; emoji as icons.
14. Stock or inconsistent food photos, mixed ratios, text or watermarks on images.
15. Heavy drop shadows on every card; decorative gradients with no meaning.
16. Banner carousels stacked on home; countdown timers and urgency pop-ups at checkout.
17. Fees behind an info icon; pre-ticked extras; a tip default that guilt-trips.
18. Blank empty states and disabled tabs.
19. Ignoring Dynamic Type, Bold Text, Reduce Motion and Reduce Transparency.
20. Marketplace UI kits: they bring items 4, 6, 7, 13 and 15 together.

---

## 4. Premium principles for this product

1. **The price is the truth.** The first price shown includes what the customer will pay; every fee has a name and a reason on the surface; the total never jumps. This is our main difference from the incumbents.
2. **Content is the brand.** Food, products and the courier's progress carry the colour. Chrome is quiet, tinted neutral, and gets out of the way.
3. **One accent, used for decisions.** Primary action, selection and live status. Verticals get tints, not competing brand colours.
4. **Numerals are heroes.** Prices, ETAs, timers and pay are set large in tabular figures and animate when they change.
5. **Six hero objects, plain everything else.** Service tiles, item sheet, order tracker, voucher, offer card, kitchen ticket. These get custom motion, haptics and illustration.
6. **Motion explains, then leaves.** Springs with little or no bounce, 100 to 400 ms, interruptible, with a reduced-motion version designed at the same time.
7. **Feel is designed as a set:** motion, haptic and sound together on the moments that matter (add to cart, order placed, new order in the kitchen, offer received).
8. **Glanceable first.** The tracker, the offer card and the kitchen ticket each answer one question in under a second: when, how much, what next.
9. **Ask once, remember.** Substitution rule, drop-off preference, tip preference, ripeness. Never ask twice in one flow (WCAG 3.3.7).
10. **Rules where the decision happens.** Limits, liability, holds, cancellation and rejection consequences are on the screen, not in terms.
11. **Designed for the worst case:** one hand, 200% text, Spanish, sunlight, gloves, grease, noise, no signal.
12. **Respect is visible.** No dark patterns for customers; no hidden details or penalties for couriers; alerts that cannot be missed for kitchens.
13. **Platform manners.** Native navigation gestures, system sheets and haptics; our own tokens, type and icons. A brand-owned frosted material with an opaque fallback, not imitation glass.
14. **Accessible by construction.** Contrast is tested on token pairs in CI; every drag has a tap; every status has an icon and text as well as colour.
15. **Original.** No competitor's palette, mascot or layout is copied; no marketplace UI kit is used.

---

## 5. US constraints that shape the UI

### 5.1 All-in price and fee display

| Rule | What it requires | Tag |
| :--- | :--- | :--- |
| FTC fee rule, 16 CFR 464, in force 12 May 2025 | Covers only live-event tickets and short-term lodging, not delivery. Still the model: total price first and most prominent; no vague fee names | [V] |
| FTC delivery-fee rulemaking | Advance notice only, 91 FR 20381, 16 Apr 2026, comments closed 18 May 2026. Covers food and grocery, delivery and pick-up. Topics: total price, the nature, purpose, amount and recipient of fees and tips, what makes a fee vary, "free delivery" claims, app prices above in-store prices, personalised pricing | [V]; no later proposal found [U] |
| FTC v. Grubhub, order entered 31 Dec 2024 ($24.8M plus $200K) | Store page must show every additional fee wherever a delivery cost is shown; cart must show each fee with its purpose and amount, and the total. "Clear and conspicuous" in an app means unavoidable: it fails if the user must tap a link or an icon; and it must be in each language in which the claim appears | [V, order text] |
| FTC v. Instacart, announced 18 Dec 2025 ($60M) | Any "free delivery" claim must disclose other fees right there. Refund screens must show every remedy, not default to credit | [V, order text]; entry date [U] |
| California SB 478 (1 Jul 2024) and SB 1524 | All mandatory fees in the advertised price. The restaurant and grocery exemption does not cover delivery platforms | [V, code mirror] |
| California Fair Food Delivery Act | Item price never above the restaurant's posted price; itemised breakdown; notice that the platform charges the restaurant a commission; a route to a real person | [V, code mirror] |
| Minnesota (1 Jan 2025) | Delivery platforms comply by showing the fee and its amount at store or item selection, then an itemised subtotal page before checkout | [V statute]; date [U] |
| Colorado HB25-1090 (1 Jan 2026) | Total price disclosure; a similar delivery-platform path | [V]; subtotal detail [S] |
| Massachusetts 940 CMR 38 (2 Sep 2025) | Total price whenever a price is shown; delivery services must show the maximum mandatory delivery fee | [U, site blocked] |
| Virginia (1 Jul 2025), Oregon (1 Jan 2026), Connecticut (1 Jul 2026), Illinois (Jan 2027) | All-in price laws with shipping and tax carve-outs; Illinois has its own delivery-platform path | [S] |

**UI requirements**
1. One national pattern that meets the strictest rules: fees visible at store selection, full itemisation in the cart, total before pay.
2. Store card and store page: next to any delivery cost, every other fee as an amount, percentage or range, visible without a tap.
3. Cart: each fee on its own line with a plain name, a one-line purpose and the amount; running total; tax and tip as separate lines.
4. Checkout: the final total is at least as prominent as any other price.
5. Name fees for what they are. No "taxes and fees" bundle.
6. "Free delivery" only if no other mandatory platform fee applies, or state the other fees in the same banner, same language.
7. Say what drives a variable fee. Flag when menu prices differ from in-store (already a product rule).
8. Refund screen lists every remedy and lets the customer choose (already a product rule).
9. Parcels fall outside the food rules but probably inside state all-in laws. **COUNSEL**.

### 5.2 Tipping

- **New York City, Local Laws 107 and 108 of 2025, in force 26 Jan 2026:** a conspicuous, plain-language chance to tip before or at the same time the order is placed; the options must include one of at least 10% of the purchase price and a way to enter another amount or percentage. The text requires a 10% option, not a 10% default [V, law text].
- New York City also requires disclosing how much of each tip reaches the worker, next to the tip prompt [V for the requirement, U for the exact placement wording].
- California: tips go wholly to the courier and cannot offset pay [V]. Colorado: the customer must be told what the company pays the driver [V].
- After the city's 2023 pay law, apps that moved tipping to after checkout saw average tips fall from $3.66 to $0.93 [S]. Tip placement is a product decision with real effect on courier income.
- A pre-selected tip risks being treated as a mandatory fee. **COUNSEL**.

**UI requirements:** tip selector on checkout before "Place order"; one option at 10% or more; Custom by amount or percent; No tip; the "100% to your courier" line directly under it; tip can be raised after delivery and the courier is told; a platform fee is never called a tip.

### 5.3 Courier offer screen

- **New York City:** before acceptance show pickup address, drop-off location, estimated time and routed distance with the route, direct distance, any tip, and pay excluding tips; pay at least what was shown. Couriers can set a maximum distance in steps of one mile or less and refuse bridges and tunnels, with no penalty [V].
- **Seattle (in force 13 Jan 2024):** 2026 minimums of $0.47 a minute, $0.80 a mile, $5.34 an offer [V via a posted notice]. Offer contents (time, miles, locations, guaranteed pay, tip, business names, physical effort) and a two-minute review window [U, city site blocked]. **COUNSEL** before a Seattle launch.
- **Colorado:** at least 60 seconds to decide; disclose what the customer paid, what the driver is paid, and distance [V].
- **California:** an itemised breakdown of each payment: base, tips, bonuses [V].

**UI requirements:** the offer card in 2.7; a timer of at least 60 seconds with a non-timed way to read the details; decline without penalty; distance and bridge settings; a receipt after each job; a notice when a tip changes; rights notices in English and Spanish.

### 5.4 Accessibility

- **WCAG 2.2 AA, the criteria new in 2.2 that matter here** [V]:
  - 2.4.11 Focus not obscured: sticky cart bars, sheets and map overlays must not cover the focused control.
  - 2.5.7 Dragging movements: map pin, swipe-to-accept, slide-to-confirm and reordering each need a single-tap alternative.
  - 2.5.8 Target size: at least 24 x 24 px; we use 44 pt and 48 dp.
  - 3.2.6 Consistent help: Help in the same place in every app, including checkout and live order.
  - 3.3.7 Redundant entry: prefill what was already given.
  - 3.3.8 Accessible authentication: paste, password managers, passkeys and code autofill; no puzzle without an alternative.
- **Law:** no federal regulation sets a standard for private apps. The DOJ rule covers government only (WCAG 2.1 AA), and its dates moved in April 2026 to April 2027 and April 2028 [V]. Courts use WCAG 2.1 AA as the benchmark and suits keep rising [U]. Our WCAG 2.2 AA gate covers it. **COUNSEL** on exposure.
- **Apple Accessibility Nutrition Labels:** voluntary today, to become required with notice, no date published. To claim a feature, every common task (first launch, login, purchase, settings) must work with it. The Larger Text claim needs text to reach 200% with wrapping, not truncation [V].

### 5.5 Text size and motion

- iOS body is 17 pt by default and 53 pt at the largest accessibility size, about 310% [V]. Android scales to 200%, non-linearly [V].
- Design and test at iOS AX5 and Android 200%: wrap, stack rows, let cards grow; never truncate a price, fee, total or disclosure. The offer card, cart and checkout total must stay readable at 200% without horizontal scrolling.
- Reduce motion: replace slides, parallax, map fly-to and confetti with fades; stop looping animations. Flutter 3.50 adds `MediaQueryData.reduceMotion`; `disableAnimations` alone does not reflect the iOS setting [V].
- The plan's goldens at 1.0, 1.3 and 2.0 should add one iOS AX5 pass for the customer checkout.

### 5.6 English plus Spanish

- Expansion from English (W3C, citing IBM): up to 10 characters 200 to 300%; 11 to 20 characters 180 to 200%; 21 to 30, 160 to 180%; over 70, about 130% [V]. Running Spanish is roughly 20 to 30% longer [U].
- No fixed-width buttons; two-line labels allowed; short labels budgeted at double width.
- `es-US` formats money like `en-US` ($1,234.56); spell out months to avoid day/month confusion [U].
- Voice: informal "tú" is usual in US consumer apps; pick one and keep it; legal text reviewed by a native US Spanish legal translator [U].
- **Any fee, "free delivery", subscription or consent disclosure must exist in Spanish wherever the Spanish claim appears** [V, FTC orders].
- California Civil Code 1632 requires translated contracts only for listed contract types; ordinary orders are unlikely to trigger it, courier or merchant financing might [V text]. **COUNSEL**.

### 5.7 Other UI-visible rules

- Account deletion inside each app (Apple) and also on the web (Google Play) [V].
- Precise location is sensitive data in most state privacy laws; show our own plain explainer before the system prompt; address entry must work without location [U]. **COUNSEL**.
- "Your Privacy Choices" link and icon if any data is sold or shared for advertising [U]. **COUNSEL**.
- Marketing texts need a separate unticked consent, apart from order-status texts [U]. **COUNSEL**.
- If a membership arrives in P8: terms next to the join button, cancel as easy as joining, in the same place [V, FTC orders]. New York City's click-to-cancel rule is reported in force from 1 Oct 2026 [U].

---

## 6. Six brand and visual directions

### 6.0 How each direction becomes a token set

All six share one structure in `packages/design_system/tokens/tokens.json`, so the four reference screens are built once and re-skinned.

| Tier | Holds | Changes per direction |
| :--- | :--- | :--- |
| Primitive | Colour ramps (12 steps per hue, designed in OKLCH), type families and scale, spacing (4 base), radii, durations, spring pairs, elevation | Yes |
| Semantic | Roles with a light and a dark mapping: `bg`, `surface`, `surfaceRaised`, `text`, `textMuted`, `border`, `primary`, `onPrimary`, `accent`, `onAccent`, `success`, `warning`, `danger`, `info`, and six `vertical.*` tints | Mapping changes; role names never do |
| Component | `button.primary.*`, `tile.service.*`, `card.product.*`, `sheet.item.*`, `tracker.*`, `voucher.*`, `offerCard.*`, `ticket.*` | Mostly radius, shape and motion personality |

**Shared across all six directions**
- **Status colours**, so kitchens and couriers learn one language. On light surfaces: success `#1B6E3C`, warning `#8A5300`, danger `#B3261E`, info `#1D4FB8` (6.3:1 to 7.3:1 on white; 5.8:1 or better on every light background of the six directions). On dark surfaces: `#6FD39B`, `#F5C26B`, `#FF9A8F`, `#9DB8FF` (8.0:1 or better on every dark background and surface of the six directions). Status is always colour plus icon plus text.
- **Motion tokens:** `duration.instant` 100 ms, `quick` 200, `base` 300, `slow` 400; springs given as duration and bounce, which Flutter supports directly through `SpringDescription.withDurationAndBounce` [V]; a reduced-motion value beside every motion token.
- **Type scale:** display 34, title 28, 22 and 20, body 17 and 15, label 13 and 12 (logical px), with a tracking table per family and tabular figures on every numeric role.
- **Spacing:** 4, 8, 12, 16, 20, 24, 32, 40, 56. **Targets:** 48 minimum.
- **QR and barcode surfaces** stay white in both themes.

**Contrast method.** WCAG 2.x relative luminance, computed by script for ten pairs per theme per direction: 120 pairs, all pass. Text pairs need 4.5:1; primary as a non-text element and borders for input outlines need 3:1. `border` below is the strong boundary used for inputs and focus; decorative dividers are lighter and not relied on. The same script should become the CI contrast test the plan calls for.

**Names are placeholders.** None has had a trademark check. Fonts marked "test tabular figures" must be checked in the real font file before P1 sign-off.

### 6.1 Hearth

*Warm, culinary, neighbourly. The app feels like a well-run local kitchen.*

- **Name ideas:** Hearth, Ember, Larder, Tablefare.
- **Best for:** restaurant-led zones and a community positioning (the plan notes that US challengers who grew picked a community or niche).

| Role | Light | Dark |
| :--- | :--- | :--- |
| bg | `#FBF6EF` cream | `#1A1411` |
| surface | `#FFFFFF` | `#251D19` |
| text | `#2A1D17` (15.2 on bg, 16.3 on surface) | `#F6EDE3` (15.8, 14.3) |
| textMuted | `#6B5B52` (6.0, 6.5) | `#B8A99C` (8.0, 7.3) |
| primary / onPrimary | `#B4472B` clay / `#FFFFFF` (5.4) | `#F08A6A` / `#2A0F06` (7.3) |
| primary on bg, surface | 5.0, 5.4 | 7.4, 6.7 |
| accent / onAccent | `#2F5D50` pine / `#FFFFFF` (7.5) | `#8FC7B4` / `#0B2219` (8.8) |
| border | `#8F7F72` (3.6, 3.9) | `#8A7A6E` (4.4, 4.0) |

- **Type:** Fraunces (display; soft axis slightly up, used at 22 and above) with Plus Jakarta Sans (text and numerals; tabular figures confirmed [V]). Both OFL.
- **Icons:** Phosphor Regular, with Duotone for service tiles and Fill for selected. MIT. Ship as SVG assets (the official Flutter package is stale, section 7).
- **Imagery:** warm natural light, linen, wood and ceramic; top-down plates and 45-degree hands-in shots; placeholder is a clay-tinted paper texture with a line drawing of the dish type.
- **Shape:** superellipse radii 12, 16 and 24; pill buttons; hairline warm borders; almost no shadow.
- **Motion personality:** settles like a plate being set down. Spatial spring 0.45 s with bounce 0.12; effects 0.25 s with no bounce; add-to-cart is a small drop-and-settle with a light impact.
- **Tone of voice:** warm, plain, a little dry. "Dinner's on its way." "Your tip goes straight to Sam." "Estamos preparando tu pedido."
- **Risks:** serif display needs care at 200% text; clay must stay clearly different from the danger red (it does: different hue, and danger always carries an icon).

### 6.2 Greenhouse

*Fresh, daylight, produce-first. Calm confidence about quality.*

- **Name ideas:** Greenhouse, Sprig, Crate & Leaf, Morrow Market.
- **Best for:** a grocery-led strategy, especially if the client's own store is the anchor.

| Role | Light | Dark |
| :--- | :--- | :--- |
| bg | `#F6F8F3` | `#0E1712` |
| surface | `#FFFFFF` | `#16221B` |
| text | `#14231B` (15.3, 16.3) | `#EAF2EC` (16.0, 14.4) |
| textMuted | `#53645A` (5.9, 6.3) | `#A3B5A9` (8.5, 7.6) |
| primary / onPrimary | `#1F6B45` forest / `#FFFFFF` (6.5) | `#6FD39B` / `#062414` (9.0) |
| primary on bg, surface | 6.1, 6.5 | 10.0, 9.0 |
| accent / onAccent | `#F2C230` citrus / `#2B2100` (9.5) | `#F5CF57` / `#2B2100` (10.6) |
| border | `#7C8C82` (3.3, 3.5) | `#74857A` (4.7, 4.2) |

- **Type:** Bricolage Grotesque (display; width and optical-size axes give it character; test tabular figures) with Manrope (text and numerals; tabular figures confirmed [V]). Both OFL.
- **Icons:** Lucide at 1.75 stroke, round caps. ISC. `lucide_icons_flutter` 4.0.5 (third-party publisher) or SVG.
- **Imagery:** bright daylight on white or pale stone, single products centred with a soft contact shadow, produce shown whole and cut; placeholder is a pale green field with the category glyph.
- **Shape:** radii 8, 12 and 20; product cards flat with a tinted image well; citrus used only for offers and the in-cart mark.
- **Motion personality:** light and quick, like setting things in a basket. Spatial 0.35 s with bounce 0.08; steppers tick with a selection haptic; a found item ticks green in the tracker.
- **Tone of voice:** clear, practical, kind. "Picked today." "No ripe avocados, so we chose the closest match. Okay?" "Elegimos la mejor opción."
- **Risks:** green is the most crowded hue in US delivery (several incumbents use it), so distinctiveness must come from the type and the citrus accent. Success green and brand green share a hue, so success always carries a tick icon and text.

### 6.3 Supper Club

*Dark-first, evening, a little theatrical. The premium statement.*

- **Name ideas:** Supper Club, Nocturne, Afterdark, Velvet Hour.
- **Best for:** an upscale restaurant positioning and the dine-in deals vertical, where the voucher becomes a membership-like object.

| Role | Light | Dark (default) |
| :--- | :--- | :--- |
| bg | `#FAF7F2` | `#121016` |
| surface | `#FFFFFF` | `#1C1922` |
| text | `#1B1722` (16.5, 17.6) | `#F4EFE6` (16.5, 15.1) |
| textMuted | `#615A6B` (6.2, 6.6) | `#ADA6B5` (8.0, 7.3) |
| primary / onPrimary | `#3A2A52` aubergine / `#FFFFFF` (12.9) | `#E8B04A` saffron / `#2A1B00` (8.6) |
| primary on bg, surface | 12.0, 12.9 | 9.7, 8.9 |
| accent / onAccent | `#E8B04A` / `#2A1B00` (8.6) | `#C3A6F2` / `#22123D` (8.2) |
| border | `#8A8294` (3.5, 3.7) | `#7D7688` (4.3, 4.0) |

- **Type:** Instrument Serif (display only: one weight plus italic, for titles and the voucher) with Geist (text and numerals; test tabular figures). Both OFL.
- **Icons:** Phosphor Light, with Fill for selected. MIT.
- **Imagery:** low-key, moody light with a single highlight; dark slate and brass; food photos get a subtle vignette so merchant photos of mixed quality sit together; placeholder is a saffron line drawing on aubergine.
- **Shape:** radii 4, 10 and 20; thin saffron hairlines; a frosted bar is allowed on navigation only.
- **Motion personality:** slow, smooth, no bounce. Spatial 0.5 s with bounce 0; cross-fades and gentle scale; a single soft shimmer across the voucher when it refreshes; success haptic on redemption.
- **Tone of voice:** assured, brief, hospitable. "Your table is waiting." "Arriving 7:42 to 7:50." "Tu mesa te espera."
- **Risks:** dark-first is a poor fit for grocery browsing and for outdoor courier use, so the light mapping must be equally strong and the courier app follows ambient light. One display weight limits hierarchy. Saffron as primary means the primary button is light-on-dark-text, which must be consistent everywhere.

### 6.4 Relay

*Precise, fast, trustworthy. Logistics you can see working.*

- **Name ideas:** Relay, Vector, Parcelwise, Northline.
- **Best for:** a platform positioning across all six verticals, parcels and shops included, and a product whose promise is reliability and honest numbers.

| Role | Light | Dark |
| :--- | :--- | :--- |
| bg | `#F5F7FA` | `#0B1020` |
| surface | `#FFFFFF` | `#131A2E` |
| text | `#0E1726` (16.7, 18.0) | `#E8EDF8` (16.1, 14.7) |
| textMuted | `#55617A` (5.8, 6.2) | `#9AA6C0` (7.7, 7.1) |
| primary / onPrimary | `#2447D9` cobalt / `#FFFFFF` (7.1) | `#8AA2FF` / `#06134A` (7.3) |
| primary on bg, surface | 6.6, 7.1 | 7.8, 7.2 |
| accent / onAccent | `#C6F03C` signal lime / `#1A2400` (12.3) | `#C6F03C` / `#1A2400` (12.3) |
| border | `#7A869E` (3.4, 3.7) | `#6F7B96` (4.5, 4.1) |

- **Type:** Space Grotesk (display and all large numerals; tabular figures confirmed [V]) with Inter (text; tabular figures and slashed zero confirmed [V]; optical-size axis). Both OFL.
- **Icons:** Material Symbols Sharp at weight 300, grade 0, with the fill axis animating on selection. Apache 2.0. `material_symbols_icons` 4.2960.0.
- **Imagery:** clean, even light on cool neutral backgrounds; consistent crops; maps and routes treated as imagery (the route line is the brand's hero graphic); placeholder is a cool grid with a route motif.
- **Shape:** radii 6, 10 and 16; crisp 1 px borders; signal lime only for "live" (courier moving, timer running, in-cart count).
- **Motion personality:** snappy and exact. Spatial 0.3 s with bounce 0; digits roll when totals or ETAs change; the progress bar reserves its final stretch for the last two minutes.
- **Tone of voice:** direct, numerical, calm. "Arriving 6:42 to 6:50." "Delivery $2.99. Service $1.80: card processing and support." "Llega entre 6:42 y 6:50."
- **Risks:** blue reads as fintech or ride-hailing and is less appetising, so food photography must be warm and large. Lime needs dark text on it, always.

### 6.5 Jamboree

*Playful, bold, expressive. Six verticals, six colours, one personality.*

- **Name ideas:** Jamboree, Bop, Zesto, Hopscotch.
- **Best for:** a younger, deal-seeking audience and a marketing-led launch; closest to Material 3 Expressive.

| Role | Light | Dark |
| :--- | :--- | :--- |
| bg | `#FFFBF5` | `#130E22` |
| surface | `#FFFFFF` | `#1D1633` |
| text | `#1E1633` (16.7, 17.2) | `#F3EEFF` (16.6, 15.2) |
| textMuted | `#5E5673` (6.7, 6.9) | `#B0A6CC` (8.2, 7.6) |
| primary / onPrimary | `#6B3DF0` violet / `#FFFFFF` (5.9) | `#B49CFF` / `#1F0A5C` (7.3) |
| primary on bg, surface | 5.7, 5.9 | 8.2, 7.5 |
| accent / onAccent | `#FFC53D` sunshine / `#2B1D00` (10.4) | `#FFD166` / `#2B1D00` (11.4) |
| border | `#857D99` (3.8, 3.9) | `#7B7296` (4.2, 3.9) |

- **Vertical tints** (tile backgrounds with dark text; each pair to be added to the contrast test): tomato for restaurants, mint for grocery, sky for shops, sunshine for parcels, peach for pick-up, lilac for dine-in.
- **Type:** Gabarito (display, chunky; test tabular figures) with DM Sans (text; optical-size axis; test tabular figures). Both OFL.
- **Icons:** Hugeicons free (Stroke Rounded, MIT, `hugeicons` 4.4.0) or Phosphor Fill and Duotone.
- **Imagery:** food and products cut out on solid colour fields, hard-edged shapes behind them, sticker-like badges; placeholder is the vertical's colour with a bold glyph.
- **Shape:** radii 16, 24 and full; shape morphing on selection (a tile's corner radius eases as it is pressed).
- **Motion personality:** springy and happy, with discipline. Spatial 0.45 s with bounce 0.25 on hero objects only; lists and sheets use bounce 0; a Rive character or mark reacts to order states.
- **Tone of voice:** upbeat, short, never childish about money. "Nice pick." "On the way!" Fee lines stay plain: "Service fee $1.80". "¡Ya va en camino!"
- **Risks:** the easiest direction to make look cheap; needs the strictest accent discipline. Violet is used by other quick-commerce brands abroad. Bounce must drop to zero under reduced motion. The kitchen display and courier app use a calmer subset.

### 6.6 Folio

*Editorial, monochrome, quiet. Photography and type do all the work.*

- **Name ideas:** Folio, Plain Table, Margin, Edition.
- **Best for:** a design-led, curated positioning with strong merchant photography; the most "Apple Design Award" in spirit.

| Role | Light | Dark |
| :--- | :--- | :--- |
| bg | `#F7F5F0` paper | `#0F0F0E` |
| surface | `#FFFFFF` | `#1A1A18` |
| text | `#111111` (17.3, 18.9) | `#F2F0EA` (16.8, 15.3) |
| textMuted | `#5C5C58` (6.2, 6.7) | `#A8A69F` (7.9, 7.2) |
| primary / onPrimary | `#111111` ink / `#F7F5F0` (17.3) | `#F2F0EA` / `#111111` (16.6) |
| accent / onAccent | `#C7401A` persimmon / `#FFFFFF` (5.0) | `#FF8A5C` / `#2B0D00` (7.8) |
| border | `#85837D` (3.5, 3.8) | `#7A7872` (4.3, 4.0) |

- **Type:** Newsreader (display and editorial moments; optical sizes; test tabular figures) with Hanken Grotesk (text and numerals; test tabular figures). Both OFL.
- **Icons:** Iconoir at 1.5 stroke (MIT, `iconoir_flutter` 7.12.2, official publisher).
- **Imagery:** large, full-bleed, magazine-style with generous margins and captions; strict photo standards because the design has nowhere to hide; placeholder is paper with a small-caps category label.
- **Shape:** radii 2, 6 and 12; rules and whitespace instead of cards; persimmon only for the primary decision on a screen and live status.
- **Motion personality:** restrained. Spatial 0.35 s with bounce 0; fade-through between sections; image-to-detail shared element is the one flourish.
- **Tone of voice:** concise, literate, no exclamation marks. "Tonight, nearby." "Total $31.40, all fees included." "Total $31.40, todo incluido."
- **Risks:** black-and-white is associated with another large US platform, so the paper tone, serif and persimmon must do the distinguishing. Depends on photo quality that small merchants may not have. Persimmon on white passes at 5.0:1 but must not be lightened.

### 6.7 Comparison and recommendation

| | Hearth | Greenhouse | Supper Club | Relay | Jamboree | Folio |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Feeling | Warm kitchen | Fresh market | Evening luxury | Precise logistics | Playful pop | Editorial calm |
| Strongest vertical | Restaurants | Grocery | Dine-in, restaurants | Parcels, shops, all | Deals, quick orders | Restaurants |
| Works on courier and kitchen apps | Good | Good | Light theme needed | Best | Needs a calm subset | Good |
| Tolerates poor merchant photos | Good | Medium | Good (vignette) | Medium | Best (cut-outs, colour) | Poor |
| Distinct from US incumbents | High | Low to medium | High | Medium | Medium | Medium |
| Tabular figures confirmed | Yes (text face) | Yes (text face) | To test | Yes (both) | To test | To test |
| Build risk | Low | Low | Medium | Low | High | Medium |

> Superseded on 9 Dec 2026 by the owner's choice of Greenhouse (section 6.8). Kept for the record.

**Build first: Hearth and Relay.**
- They answer the client's biggest open question from opposite ends: is this brand about food and neighbourhood, or about reliable delivery of anything? The six verticals pull both ways, and seeing the same four screens in both will make the choice concrete.
- Both hold up in all three apps and in dark mode, both tolerate average merchant photos, and both use text faces with confirmed tabular figures.
- **Third, if time allows: Supper Club.** It is the clearest reading of "most premium" and tests whether the client wants dark-first. Jamboree and Folio follow, then Greenhouse, which is the least distinctive in the US market.

The plan still calls for all six in Widgetbook. This order only decides which are built and reviewed first.

### 6.8 Decision: Greenhouse, in glass

**What was decided.** On 9 Dec 2026 the owner reviewed the six directions as static HTML mock-ups, rejected the flat versions as not premium enough, asked for research into modern glass interfaces, and then chose Greenhouse rendered with a glass floating layer. Greenhouse was then taken through nine customer screens, three courier screens, a merchant tablet board and three merchant phone screens, in dark and light. The mock-ups are throwaway HTML outside the repository; they are a visual reference, not Flutter code.

**What this changes in this report.** The palette, type, icons and voice in 6.2 stand, with the light-theme changes below. The ranking in 6.7 is superseded. The risk named in 6.2 remains true: green is crowded in US delivery, so the glass material, Bricolage Grotesque and the citrus accent have to carry the distinctiveness.

#### 6.8.1 What the glass research found

Tags as in the rest of the report. "Derived" marks our own calculation or synthesis.

1. **Glass is a layer, not a skin.** Apple's rule is that Liquid Glass belongs on controls and navigation floating above content, never in the content layer, and is used sparingly [V]. In every shipped delivery, grocery, ride-hail and travel app we could inspect, glass is confined to the floating layer (tab bar, search pill, mode switch, buttons over a hero photo); menus, product grids, prices, fee rows and codes sit on opaque surfaces [V for the App Store listings opened on 9 Dec 2026; the reading of materials from screenshots is ours].
2. **Glass needs something behind it.** Over a flat background it shows nothing; it needs photos, a map, or an ambient gradient [V, NN/g and Figma guidance]. This is why the first light theme failed: white glass on an off-white screen.
3. **What separates the 2025-26 look from 2020 glassmorphism** is edge refraction, a directional rim highlight, thicker frost on larger surfaces, tint that adapts to what is behind, concentric corners, a scroll-edge fade, and elements that morph [V, Apple's WWDC25 design sessions]. Apple publishes no pixel values apart from a 35% dimming layer under clear glass [V].
4. **Only tint guarantees contrast.** Blur does not change the worst case: a white area behind glass is still white after blurring. White text needs a dark tint of about 54% over a worst-case white backdrop; near-black text needs a white tint of about 51% over worst-case black [derived, WCAG 2.x arithmetic]. Apple's 35% dim gives white text about 2.4:1 and is not a text guarantee [derived].
5. **It must work with glass off.** iOS has Reduce Transparency and Increase Contrast, and iOS 27 added a user control from clear to tinted [V for the accessibility settings; S for the iOS 27 control]. Every glass element needs a solid twin with the same geometry.
6. **The criticism is about legibility.** NN/g's review of iOS 26 found text over photos, controls blending into content and smaller targets [V]. One agency measured contrast as low as 1.5:1 in the beta [V, single-firm measurement, method not published]. We found no peer-reviewed legibility study of glass interfaces.
7. **Courier and kitchen apps should be almost entirely solid.** Every courier app in the store is opaque with very large numerals and solid action buttons, and kitchen displays use solid colour blocks [V, App Store listings; V, Toast's KDS overview]. Reports that glass is hard to read in bright daylight are reviewer impressions, not measurements [U].
8. **Light mode needs more help than dark.** Sources agree that on light backgrounds glass needs a coloured backdrop, a slightly darker hairline edge and a soft shadow to keep its shape [S, design blogs; values are starting points, not tested figures].

#### 6.8.2 Material specification (values as used in the approved mock-ups)

These are CSS values from the mock-ups. They are a starting point for the Flutter `GlassSurface` and must be tuned on devices.

| Token | Dark | Light |
| :--- | :--- | :--- |
| `bg` | `#0E1712` (unchanged) | `#F2F6EE` (was `#F6F8F3`) |
| Glass fill, small (pills, chips, round buttons) | `#0F1A14` at 44% | white at 54% |
| Glass fill, small, over merchant photos (restaurant buttons, rating and time chips) | `#0F1A14` at 68% | white at 54% (same as other small glass) |
| Glass fill, large (sheets, pay bar, tab bar in light) | `#0F1A14` at 72% | white at 83% |
| Blur and saturation, small / large | 20 px, 180% / 30 px, 190% | same |
| Rim | 1 px gradient, white 52% at top-left fading to 3%, returning to 23% at bottom-right | 1 px white gradient plus an outer hairline of `#14231B` at 7% |
| Top highlight | 1 px inset, white 24% | 1 px inset, white 100% |
| Shadow | soft, wide, black 72% | two layers, tinted with the brand green (`#1F6B45` at 24 to 40%), plus a 1 px contact shadow |
| Ambient backdrop | three slow blurred fields of primary and accent at 60% on `bg`, with 13% grain | mint `#6FD9A0`, amber `#FFD45C` and teal `#4FC79A` at 80% on a green-to-cream gradient, with 7% grain |
| Solid cards on `bg` | `surface` with a 1 px inner outline | white, no outline, lifted by a 1 px ring at 5% and a soft shadow |
| Primary button in light | n/a (flat `#6FD39B`) | gradient `#27805A` to `#1B5E3D` with a green shadow |
| New-order edge (merchant) | accent `#F5CF57` | `#B87A00` (the accent is too pale on white) |

**Contrast, recomputed for the changed light values (WCAG 2.x, by script):** text on the new `bg` 14.9:1; muted text 5.8:1; primary 5.9:1; border 3.2:1; white on the lightest part of the button gradient 4.9:1; the `#B87A00` edge 3.6:1 on white and 3.3:1 on `bg`. All pass their thresholds. The 120-pair table in 6.0 was not re-run; only these pairs changed.

**Worst-case contrast of text on glass [derived]:** large dark glass over pure white 6.7:1; large light glass over pure black 11.0:1; small light glass over pure black 4.7:1. Small dark glass at 44% over pure white is 2.7:1, which fails, so it is used only over backdrops we control (the dark ambient backdrop and the dark map). Over merchant photos, which we do not control, small dark glass is raised to 68%: 5.7:1 over pure white. This was fixed in the mock-up on 9 Dec 2026 for the restaurant screen's round buttons and its rating and time chips. Rule for the build: any dark glass that can sit over a merchant photo uses the 68% fill.

#### 6.8.3 Where glass goes, screen by screen

| Screen | Glass | Solid |
| :--- | :--- | :--- |
| Home | Search field, Delivery / Pick-up switch, caption on the market photo, tab bar | Service tiles, product cards, cart button |
| Aisle | Title pill, round buttons, category chips | Product grid, prices, stepper, cart button |
| Product sheet | The sheet itself (large glass) over the dimmed aisle | Add / update button |
| Checkout | Title pill and the bar holding the pay button | Every line item, fee row, tip option and the total |
| Replacement approval | The approval sheet over the ambient backdrop | Approve and refund buttons |
| Live tracking | Round map buttons, title pill, the arrival sheet | Progress segments; call and chat buttons |
| Restaurant | Round buttons and the rating and time chips over the photo | Menu panel, items, prices, cart button |
| Dine-in voucher | The voucher card | The QR, always on white |
| Parcel | Title pill and the bar holding the book button | Address, size tiles, prohibited-items check, fare rows |
| Courier offer | Two small pills over the map (status, today's earnings) | Offer sheet, pay figure, accept and decline |
| Courier pick list, earnings | None | Everything |
| Merchant board, new order, availability, payouts | None | Everything |

Rules: one glass layer, never glass on glass; one filled primary action per screen; money, fees, legal text and codes are never on glass (this also keeps the fee disclosures in section 5 unambiguous).

#### 6.8.4 Building it in Flutter

- **Do not depend on a glass package for the foundation.** Official Liquid Glass support is still on a feature branch of `flutter/packages`; `liquid_glass_renderer` is 1.0.0-dev.3 and needs the preview Flutter GPU flag; `liquid_glass_widgets` 1.27.0 is the most credible third-party option and could sit behind our own widget later [V, pub.dev and GitHub on 9 Dec 2026].
- **One `GlassSurface` widget in the design system, three tiers with identical geometry:** `full` (one shared backdrop capture per screen, blur, tint, rim, grain), `reduced` (no backdrop read: pre-blurred or gradient fake glass), `solid` (opaque surface, hairline). Feature code never calls `BackdropFilter` directly. This refines the blur budget in 7.2.
- **Budget:** one backdrop capture per route; none inside scrolling lists; no live blur over the map (tinted clear glass there). On a Pixel 10 each independent backdrop filter cost a full-screen readback of about 115 mW, a second stacked layer broke the 120 Hz frame budget, and sharing one group cut the cost [V, the `liquid_glass_renderer` performance audit].
- **Forced solid** under Reduce Transparency, high contrast, battery saver and on weak GPUs. iOS Reduce Transparency is not exposed by Flutter and needs a small platform channel [U, to confirm in implementation].
- **Courier app defaults to `reduced`, merchant app to `solid`.**
- **No measurement exists for our target phones** (Galaxy A35 or A55, Redmi Note 13, Pixel 7a). The published numbers are a Pixel 10 and iPhones [V]. A device pass on home, map and the checkout sheet, with glass off, reduced and full, is required before the direction is frozen.

#### 6.8.5 Open items before P1 sign-off

1. Device profiling on mid-range Android (6.8.4).
2. Re-run the full contrast script with the changed light values and add the glass worst cases to it.
3. Confirm Bricolage Grotesque's tabular figures in the font file (still open from 6.2).
4. Trademark check on the name (still open from 6.0).
5. Rebuild the reference screens in Flutter and Widgetbook, with goldens in all three glass tiers, light and dark. The HTML mock-ups cannot show real blur cost, text scaling to 200%, Spanish, or screen-reader behaviour.

---

## 7. Flutter implementation notes and packages

### 7.1 The platform, as verified

- Flutter 3.50.2 with Dart 3.14.2 was released on 5 Dec 2026 [V].
- Impeller is the only renderer on iOS and the default on Android API 29 and above (Vulkan, with OpenGL ES fallback on emulators, older MediaTek, older PowerVR and older Samsung Xclipse GPUs) [V]. API 28 and below use the legacy renderer [V]; our minSdk 24 means a few old devices get it.
- `material_ui` (1.13.0) and `cupertino_ui` (1.1.8) ship about weekly; pin exact versions [V]. `MaterialUiCompatibilityBridge` covers third-party packages that still import the old libraries, except those whose public API takes the old types [V].
- **Known 3.50 gap:** `flutter gen-l10n` still emits the deprecated localisation delegates, so non-English locales can fail at runtime; build the delegate list from `AppLocalizations.delegate` plus `GlobalMaterialLocalizations.delegates` [V]. This affects our Spanish build and should be checked in the P0 shells.
- **120 Hz:** on iPhone add `CADisableMinimumFrameDurationOnPhone` to `Info.plist` [V key name; whether the template includes it U]. On Android, an open issue reports Flutter held at 60 Hz on some Xiaomi, Redmi and Nothing phones; setting `android:appCategory` is a suggested workaround with mixed results [V]. Measure before promising 120.
- Open Impeller issues to watch: worse performance with a platform view (maps) [V], a GPU hang with very large offscreen targets on Adreno 610 [V], a native heap growth on Adreno 725 [V].
- Liquid Glass is not in `cupertino_ui`; the tracking issue is open [V].

### 7.2 What holds 60 or 120 fps on mid-range Android

No published benchmark exists for Galaxy A35/A55, Pixel 7a or Redmi Note 13 class phones. Every verdict below is a recommendation from official cost guidance and open issues, to be confirmed by profiling.

| Effect | Mid-range Android | How | Low-end and reduced-motion fallback |
| :--- | :--- | :--- | :--- |
| Continuous (squircle) corners | Safe | Built-in `RoundedSuperellipseBorder`; prefer shape decorations over clips | Same |
| Hero and shared-element transitions | Safe | `Hero`; pre-clip images; never fly a widget containing a backdrop filter | Fade |
| Container transform, shared axis, fade through | Safe | `animations` 3.0.0; keep the destination's first frame light | Fade |
| Predictive back | Safe | Default since Flutter 3.38; use `PopScope` | System default |
| Spring physics | Safe | `SpringDescription.withDurationAndBounce`; cost is what they animate | Short fade, bounce 0 |
| Small fragment shaders (gradient, noise, sheen on a card) | Safe | `FragmentProgram`; reuse one shader object; no first-use jank on Impeller | Static gradient; freeze time |
| Shaders over live content (`ImageFilter.shader`, sampled subtrees) | Limited | Small, short-lived regions only; each is an offscreen pass | Skip |
| Backdrop blur ("frosted" bars and pills) | Limited | One `BackdropGroup` per screen with `BackdropFilter.grouped`; at most two or three tightly clipped regions, about a quarter of the screen; fixed sigma 10 to 30; animate a tint, not the blur | Opaque or 92 to 96% tinted surface; also for Reduce Transparency |
| Full-screen live blur; blur in list items; blur over the map | Avoid | Use a translucent solid sheet with a hairline and shadow | n/a |
| Refractive Liquid Glass | Avoid for now | `liquid_glass_renderer` is 1.0.0-dev.3 and needs the preview Flutter GPU flag | Brand frosted material |
| Rive (state-driven illustration, tab icons, tracker) | Safe | `rive` 0.14.11; idle state machines do not redraw | Static settled frame |
| Lottie (one-shot clips) | Safe if simple | `lottie` 3.8.2; shape-only, no mattes or blurs; play at the composition rate | Final frame |
| Skeleton loading | Safe | One shimmer over the whole placeholder, not one per row | Static blocks |
| Blur-up image placeholders | Safe | BlurHash or a tiny thumbnail under `cached_network_image` with a 150 to 250 ms fade | Dominant colour |
| Live map with moving courier | Limited | One platform view; interpolate one marker in-house, 15 to 30 updates a second; update `padding` when the sheet settles | Static map image in lists |
| Variable-font axis animation | Limited | Short labels only | None |
| Haptics | Safe | Built-in `HapticFeedback` | Respect system setting |

**Effects tier.** Ship a three-level switch (full, reduced, minimal) chosen at first launch from a one-second frame-timing probe plus the reduce-motion setting, so low-end phones get opaque surfaces and fades automatically (recommendation).

**Profiling plan.** One Mali phone (Pixel 7a or Galaxy A35), one Xclipse (Galaxy A55), one low Adreno or MediaTek (Redmi Note 13), one ProMotion iPhone, one 60 Hz iPhone. Profile mode; record UI and raster time on the four reference screens. Pass mark: 99th-percentile frame within the refresh budget (16.6 ms at 60 Hz, 11.1 at 90, 8.3 at 120). A steady 60 beats an uneven 120.

### 7.3 Rive versus Lottie

- **Rive** for interactive, state-driven motion: the order-status illustration, the courier marker, tab icons, favourite toggles, the voucher refresh, any brand character. One file, one state machine, driven by data binding. It is still 0.x with another major in pre-release, so pin it and wrap it behind one internal widget [V]. Native size is of the order of 2.4 MB download per Android ABI [V for native SDK; Flutter figure U].
- **Lottie** for one-shot clips a motion designer exports: success ticks, empty states. `.lottie` files need a custom decoder [V].
- Under reduced motion, both show the settled final frame.

### 7.4 Maps and overlays

- `google_maps_flutter` 2.20.1 with a cloud `mapId` for styling and advanced markers [V]. The old iOS implementation package is discontinued; the default is now `google_maps_flutter_ios_sdk9` [V].
- On mobile, light and dark map styles are handled by a style JSON or separate map IDs, not by `colorScheme` (web only) [V for web only; the rest U]. Each brand direction needs a light and a dark map style.
- There is no built-in marker animation. Interpolate between fixes with a ticker, replace only the courier marker, and move the camera less often than the marker (recommendation).
- Put the map at the bottom of a `Stack`; never rebuild it while a sheet drags; no backdrop blur above it on Android; use lite mode or a static image for maps in lists [V that these options exist].
- Alternatives: `mapbox_maps_flutter` 3.36.1 (commercial terms); `flutter_map` 8.4.0, pure Flutter with widget markers but needing a paid tile provider and with vector tiles not production-ready [V].

### 7.5 Packages (read from pub.dev on 8 Dec 2026)

| Purpose | Package | Version | Published | Licence | Publisher | Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Transitions | `animations` | 3.0.0 | 2026-08-19 | BSD-3-Clause | flutter.dev | Whether it imports `material_ui` not checked |
| Shader helpers | `flutter_shaders` | 0.1.5 | 2026-10-07 | BSD-3-Clause | flutter.dev | |
| State animation | `rive` | 0.14.11 | 2026-08-03 | MIT | rive.app | 0.x; pin |
| Clip animation | `lottie` | 3.8.2 | 2026-11-02 | MIT | xaha.dev | Mature |
| Item sheet (candidate) | `wolt_modal_sheet` | 0.12.0 | 2026-10-27 | Not read | wolt.com | Evaluate against an in-house sheet |
| Maps | `google_maps_flutter` | 2.20.1 | 2026-12-03 | BSD-3-Clause | flutter.dev | Already in the plan |
| Images | `cached_network_image` | 4.1.1 | 2026-12-02 | MIT | baseflow.com | |
| Placeholders | `flutter_blurhash` | 0.9.1 | 2025-04-22 | MIT | fluttercommunity.dev | No maintained ThumbHash package exists |
| Skeletons | `skeletonizer` | 3.0.0 | 2026-09-11 | MIT | codeness.ly | |
| Haptics (if needed) | `haptic_feedback` | 0.9.0+2 | 2026-11-19 | BSD-3-Clause | achim.io | Built-in `HapticFeedback` first |
| Authored haptics (optional) | `gaimon` | 1.5.1 | 2026-10-02 | MIT | dimitridessus.fr | Only if a designer authors patterns |
| Lock-screen tracking | `live_activities` | 2.6.1 | 2026-11-22 | MIT | dimitridessus.fr | Needs a native SwiftUI extension; Android side is beta |
| Component catalogue | `widgetbook` | 3.25.0 | 2026-06-25 | MIT | widgetbook.io | Compatibility with `material_ui` not checked |
| Vector assets | `flutter_svg` | 2.5.1 | 2026-11-25 | Not read | Not read | For icon sets shipped as SVG |
| Icons | `material_symbols_icons` | 4.2960.0 | 2026-07-23 | Apache-2.0 | Third party | |
| Icons | `lucide_icons_flutter` | 4.0.5 | 2026-11-27 | MIT | Third party | |
| Icons | `iconoir_flutter` | 7.12.2 | 2026-11-04 | MIT | iconoir.com | |
| Icons | `hugeicons` | 4.4.0 | 2026-10-30 | MIT | hugeicons.com | Free set is one style |
| Icons | `phosphor_flutter` | 2.1.0 | 2024-05-10 | MIT | phosphoricons.com | Stale; use SVG assets instead |

**Not recommended:** `liquid_glass_renderer` (pre-release, preview engine flag); `flutter_animate` 4.5.2 (no release since Nov 2024); `figma_squircle` (superseded by the built-in shape); `dynamic_color` (wallpaper colours fight a brand palette); `thumbhash` and `flutter_thumbhash` (abandoned); `google_fonts` at runtime (bundle the font files instead).

### 7.6 Fonts and icon sets with licences that allow shipped commercial apps

**Fonts.** All Google Fonts families below are SIL OFL 1.1 [V, from each family's metadata]. OFL allows bundling in commercial apps; the licence text must ship with the app (register each `OFL.txt` with `LicenseRegistry`); no visible credit is required; subsetting counts as modification, so check for a Reserved Font Name first [V].

| Font | Why it fits | Tabular figures | Used in |
| :--- | :--- | :--- | :--- |
| Inter | Neutral, tall x-height, optical sizes, slashed zero | Confirmed [V] | Relay (text) |
| Plus Jakarta Sans | Warm, friendly-modern, italics | Confirmed [V] | Hearth (text) |
| Manrope | Modern, slightly technical, geometric digits | Confirmed [V] | Greenhouse (text) |
| Space Grotesk | Technical with character; strong numerals | Confirmed [V] | Relay (display) |
| Public Sans | Civic, neutral; no longer actively maintained | Confirmed [V] | Spare |
| Fraunces | Warm "soft" serif with optical sizes | To test | Hearth (display) |
| Bricolage Grotesque | Characterful grotesque with width and optical axes | To test | Greenhouse (display) |
| Instrument Serif | Elegant display serif; one weight plus italic | Display only | Supper Club (display) |
| Geist | Precise Swiss-style sans | To test | Supper Club (text) |
| Gabarito | Chunky, playful headings | To test | Jamboree (display) |
| DM Sans | Warm geometric with optical sizes | To test | Jamboree (text) |
| Newsreader | Editorial serif built for screens, optical sizes | To test | Folio (display) |
| Hanken Grotesk | Calm neo-grotesque, nine weights | To test | Folio (text) |
| Atkinson Hyperlegible Next | Built for low-vision readers | To test | Candidate for the kitchen display |
| Figtree, Onest, Schibsted Grotesk, Archivo, Mona Sans | Further OFL options | To test | Spares |

- **Fontshare fonts (Satoshi, Cabinet Grotesk, Clash Display):** the licence allows embedding in mobile apps, but forbids modifying, subsetting or converting the files and forbids passing them to clients or contractors; each party downloads its own copy [V, read through a text proxy]. That conflicts with font files living in a shared repository, so none is used in the six directions.
- **Google Sans Flex** is OFL but reads as Google's brand; not used.
- Spanish coverage is inferred from each family's Latin subset, not tested glyph by glyph [U].

**Icon sets**

| Set | Licence | Count and styles | Note |
| :--- | :--- | :--- | :--- |
| Phosphor | MIT [V] | 1,248 icons in six weights including duotone | Best style range; ship as SVG |
| Lucide | ISC [V] | 2,181, outline, adjustable stroke | 24 px grid, 2 px stroke |
| Material Symbols | Apache 2.0 [V] | About 4,264; variable fill, weight, grade, optical size | Usable on iOS too |
| Tabler | MIT [V] | 6,916 outline and filled | `tabler_icons_next` 4.8.0 |
| Iconoir | MIT [V] | 1,383 | Official Flutter package |
| Hugeicons (free) | MIT per its README [V] | 6,000+ in one style | Pro styles are paid |
| Remix Icon | Custom licence since Jan 2026, replacing Apache 2.0 [V] | 3,200+ | App use allowed; not open source; avoid |
| Solar | CC BY 4.0, attribution required [V] | 7,479 | Avoid |
| SF Symbols | Apple platforms only [U for the licence text] | n/a | Cannot be used on Android or in logos |

---

## 8. Brand interview questions for the client

Ask one at a time. Answers feed the token sets and decide which directions survive.

**Business and position**
1. In one sentence, why should someone in your first city open this app instead of the two they already have?
2. Which of the six verticals is the reason people will first come? Which is the one you most want them to discover second?
3. Will you run your own grocery store at launch? If so, what kind of store is it (everyday, premium, specialist)?
4. What is the first launch city and neighbourhood? Who lives there?
5. Are you competing on price, on quality, on speed, or on trust? Rank them.
6. What would make a restaurant owner proud to be listed here?

**Audience**
7. Describe three real customers you expect: age, household, what they order, when.
8. How much of your audience will use the app in Spanish? Do you want Spanish to feel equal to English or translated from it?
9. Who are your couriers likely to be, and what should the app make them feel about the company?

**Personality and tone**
10. If the brand were a place to eat, what would it be: a neighbourhood kitchen, a fresh market, a late-night supper club, a dependable service counter, a street-food party, or a quiet design-led restaurant?
11. Choose three words the brand should be, and three it must never be.
12. Should the app ever be funny? Show an example of humour you like and one you dislike.
13. How formal should we be with customers: first names and "tú", or more distance?
14. How should the app sound when something goes wrong (late order, missing item, refund)?

**Look**
15. Do you already have a name, a logo, colours, fonts, or anything registered as a trademark?
16. Are there colours you love or will not accept? Any that mean something in your community or to your partners?
17. Light and bright, or dark and evening? Should the app default to one?
18. Name three apps (any category) whose look and feel you admire, and say what exactly you admire.
19. Name one delivery app you find ugly or stressful, and why.
20. Photography: will you fund professional photos for launch merchants, or must the design work with merchants' own photos?
21. Do you want a character or mascot, or a brand with no character?
22. How much motion and playfulness is right: calm and precise, or lively?

**Money and honesty**
23. Are you willing to show every fee, by name and with a reason, on the first screen where a price appears, even if the first number looks higher than competitors'? This is our main recommendation.
24. Will you ever advertise "free delivery"? Under what exact conditions?
25. Do you agree that no tip is pre-selected until counsel confirms, and that 100% of tips go to couriers?

**Practical**
26. Who signs off the brand: one person or a group? How many review rounds do you expect?
27. Has a trademark search been started for any name? Which of our placeholder names, if any, do you want checked?
28. What is the web domain, and does it constrain the name?
29. Do you need printed material to match (bags, stickers, courier clothing, store signage)?
30. Minimum iOS version: is 16.1 acceptable? (Open item in the plan; it also affects lock-screen tracking.)
31. Which two of the six directions here do you want to see first? We recommend Hearth and Relay.

---

## 9. Not verified

Treat every item here as a lead to check, not a fact.

**Competitor screens**
- The detailed anatomy of home, menu, item sheet, checkout and tracking screens in every competitor app. Sources were memory and secondary write-ups. Needs the hands-on audit.
- Everything about DoorDash's consumer, Dasher and merchant screens and its photo specifications (all DoorDash sites returned 403).
- foodpanda's unequal tile sizes and its dine-in redemption flow; Zomato District and current Swiggy Dineout flows; Seated, Resy and OpenTable voucher flows.
- Deliveroo and Just Eat Takeaway tracker write-ups and Swiggy's menu case study (Medium blocked).
- Courier offer cards for Swiggy, Zomato and Grubhub; dark mode in any courier app; Deliveroo's requirement tags.
- First-hand kitchen complaints about glare, grease and alert fatigue; Otter and Deliverect detail; whether any vendor repeats alerts until acknowledged.
- Uber's $100 parcel value cap; Roadie's base protection amount; reported parcel theft incidents.
- Review-complaint percentages come from a single third-party blog.
- Whether Zomato, talabat and Swiggy truly had no 2025 or 2026 redesign (none was found).

**Craft and platforms**
- iOS 27 changes come from MacRumors, not an Apple page. Android 17 design details come from press.
- Material 3 guideline pages would not render; values come from AndroidX source.
- Uber Eats item photo ratio; all Grubhub photo specs.
- Brand technique notes for Revolut, Wise, Monzo, Mercury, Copilot Money, Hopper, Things, Craft and CARROT Weather.
- iOS 44 pt and Android 48 dp target figures; the 4 and 8 dp grid; Material 2 dark-theme numbers.

**Law (all need counsel regardless)**
- Whether the FTC delivery-fee rulemaking has moved past the advance notice; whether the Instacart order has been entered; whether New York City's junk-fee rule is final.
- Massachusetts 940 CMR 38 and the California Attorney General's FAQ (sites blocked); Minnesota's effective date; Virginia, Oregon, Connecticut and Illinois (law-firm summaries only); other states not researched.
- Seattle's exact offer contents, review time and receipt rules (city site blocked).
- New York City's exact wording on where the tip-share disclosure sits; any agency rules on the tip prompt; whether a pre-selected tip is acceptable anywhere.
- Proposition 22 offer transparency.
- Title III litigation figures; Google Play's accessibility labelling.
- Privacy-choices link, location consent, marketing-text consent, subscription rules.
- Spanish conventions (tú or usted, `es-US` formats); which contract types Civil Code 1632 reaches.
- Parcels, vouchers, alcohol, EBT and gift cards were not researched here.

**Flutter**
- No benchmark exists for the target phones; every "safe, limited, avoid" verdict is a recommendation. Target-phone chipsets and refresh rates are from memory.
- Whether 3.50.2 fixes the listed Impeller issues; the contents of the 3.50.1 and 3.50.2 hotfixes.
- Whether `animations`, `skeletonizer`, `widgetbook` and others already import `material_ui`.
- Whether the iOS template includes the ProMotion key; whether 120 Hz is reachable on Redmi-class phones.
- Rive's size impact in Flutter and its Android 16 KB page-size compliance.
- How cloud map IDs handle dark mode on mobile; Hero behaviour under predictive back.
- Licences of `wolt_modal_sheet` and `flutter_svg` (versions and dates were read; licence fields were not).
- Whether Apple Wallet supports a rotating code on coupon passes.

**Fonts and icons**
- Tabular figures for every font marked "to test" (Fraunces, Bricolage Grotesque, Geist, Gabarito, DM Sans, Newsreader, Hanken Grotesk and the spares).
- Spanish glyph coverage (inferred from the Latin subset).
- The dated version of the Fontshare licence; General Sans; the SF Symbols licence text; Hugeicons' licence file.

**The directions**
- No placeholder name has had a trademark or domain check.
- Palettes were contrast-checked by calculation, not seen on devices, in sunlight, or by people with colour-vision differences. Jamboree's vertical tints and all component-level pairs still need adding to the contrast test.

---

**Glass research and the Greenhouse decision (section 6.8)**
- The reading of which surfaces are glass in shipped apps comes from App Store screenshots, not from running the apps.
- The 54% and 51% tint thresholds and all "worst-case" contrast figures are our own arithmetic.
- Daylight legibility of glass: reviewer impressions only.
- Whether iOS Reduce Transparency can be read from Flutter without a platform channel.
- Glass performance on mid-range Android: no measurement found.
- The iOS 27 clear-to-tinted control: press and a package's documentation, not Apple's own page.
- The mock-ups were checked by eye in one desktop browser. They were not tested on a phone, with a screen reader, at 200% text, or in Spanish.

## 10. Sources

All accessed 8 Dec 2026 unless noted. Sites that blocked access are listed at the end.

**Delivery apps and research**
- Wolt redesign: https://press.wolt.com/en-WW/259591-wolt-redesigns-app-to-power-local-commerce-growth/ and https://press.wolt.com/en-WW/259625-wolt-app-updated-a-new-way-to-discover-everything-around-you/
- Wolt bottom sheet design: https://careers.wolt.com/en/blog/tech/an-overview-of-the-multi-page-scrollable-bottom-sheet-ui-design
- Wolt retail and staged disclosure: https://careers.wolt.com/en/blog/design/designing-for-online-retail-experience
- Wolt packages and terms: https://life.wolt.com/en/fin/howto/parcel-delivery and https://explore.wolt.com/en/grc/legal/parcel-delivery-terms
- Wolt courier transparency: https://press.wolt.com/en-WW/237304-algorithmic-transparency-courier-partners/ and https://explore.wolt.com/en/est/couriers/learning-center/partner-app
- Wolt merchant app: https://merchant.wolt.com/en/est/learning-center/use-wolt-merchant-app
- Uber GO-GET 2026: https://www.uber.com/mx/en/newsroom/go-get-2026/
- Uber Live Activities engineering: https://www.uber.com/cz/en/blog/live-activity-on-ios/
- Uber Eats tracker and redesign: https://www.marketingdive.com/news/uber-eats-boosts-delivery-tracker-transparency-with-colorful-animations/552543/ and https://www.uber.com/us/en/newsroom/eatsredesign/
- Uber Eats retail fulfilment: https://developer.uber.com/docs/eats/guides/retail-order-fulfillment
- Uber Courier: https://www.uber.com/us/en/item-delivery/ and https://help.uber.com/h/c78692a6-e20a-4f3d-a35b-6b100cb4c01c and https://www.uber.com/en-GB/blog/uber-package
- Uber driver app 2024 and upfront fares: https://www.uber.com/us/en/newsroom/onlyonuber24/ and https://www.uber.com/us/en/newsroom/only-on-uber/
- Uber proof of delivery: https://developer.uber.com/docs/deliveries/guides/proof-of-delivery
- Uber Eats Orders tablet: https://merchants.ubereats.com/gb/en/resources/learning-center/uber-eats-orders-app/
- Uber Eats photo guidance: https://merchants.ubereats.com/ca/en/menu-photos/ and https://developer.uber.com/docs/eats/faq
- Uber Eats priority lawsuit: https://www.nrn.com/restaurant-technology/uber-eats-sued-over-priority-delivery-fees
- DoorDash 2023 and 2025 updates (trade press): https://www.restaurantdive.com/news/doordash-biggest-app-update-in-its-10-year-history/654064/ and https://techcrunch.com/2025/09/30/doordash-rolls-out-creator-program-for-short-form-videos-adds-new-app-features-and-dine-in-rewards and https://www.restaurantdive.com/news/doordash-going-out-in-store-rewards-reservations/761445/
- DoorDash Live Activity: https://9to5mac.com/2023/12/04/doordash-live-activities-and-dynamic-island-order-tracking/
- Grubhub 2024 features: https://restaurantdive.com/news/grubhub-adds-new-consumer-facing-app-features-carousel-wallet-menu-recommendations/723132
- foodpanda 2021 home: https://www.tbsnews.net/companies/foodpanda-unveils-refreshed-look-across-asia-228943
- Instacart replacements, preference picker, help and partner docs: https://company.instacart.com/shopper-community/providing-a-more-straightforward-replacements-experience and https://company.instacart.com/updates/introducing-preference-picker-so-you-can-get-groceries-just-how-you-like and https://docs.instacart.com/connect/post-checkout_guide/concepts/replacement_flow
- Instacart shopper pay screen: https://company.instacart.com/shopper-community/state-of-pay-update-turning-feedback-into-action
- Baymard: https://baymard.com/blog/food-delivery-and-takeout-ux-benchmark-2026 and https://baymard.com/research-articles/food-delivery-and-takeout-quantitative-ux-insights-2026 and https://baymard.com/blog/food-delivery-takeout-launch and https://baymard.com/blog/grocery-add-to-cart-buttons and https://baymard.com/blog/grocery-substitutions
- Fees and FTC context (press): https://money.com/food-delivery-fees-ftc-rule/
- NYC tipping effect: https://nyc.streetsblog.org/2026/01/13/delivery-apps-have-stolen-550m-from-workers-by-changing-how-customers-tip-report
- Review complaints (single third-party blog): https://unstar.app/hi/blog/food-delivery-app-reviews-what-customers-hate-most-2026
- India quick commerce patterns: https://inc42.com/features/zepto-swiggy-blinkit-dark-patterns-quick-commerce-boom/ and https://productgrowth.in/tools/compare/blinkit-vs-zepto-vs-instamart/
- Lalamove: https://www.lalamove.com/en-sg/faq
- Roadie: https://roadie.com/blog/2024/05/a-quick-guide-to-roadie-gig-and-delivery-vehicle-sizes-ent and https://roadie.com/trust-safety
- Voucher redemption: https://dineouttrial.freshdesk.com/support/solutions/articles/26000043781-how-do-i-redeem-use-my-dineout-passport- and https://support.theentertainerme.com/support/solutions/articles/157000368310-how-do-i-redeem-an-offer-
- Rotating codes: https://developers.google.com/wallet/generic/resources/rotating-barcodes and https://business.ticketmaster.com/safetix/
- Courier conditions: https://www.hrw.org/report/2025/05/12/gig-trap/algorithmic-wage-and-labor-exploitation-platform-work-us
- Kitchen displays: https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html and https://squareup.com/help/us/en/article/7944-get-started-with-square-kds-android and https://www.fresh.technology/products/freshkds and https://go.deliveroo.com/improved-prep-time

**Craft and platform design**
- Apple Design Awards: https://developer.apple.com/design/awards/ and /2025/ and /2024/
- Apple Human Interface Guidelines: typography, layout, color, dark-mode, materials, tab-bars, toolbars, sheets, motion, playing-haptics, sf-symbols, branding under https://developer.apple.com/design/human-interface-guidelines/
- Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- Apple's 2025 design announcement: https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/
- iOS 27 changes (press): https://www.macrumors.com/2026/06/10/how-liquid-glass-is-changing-in-ios-27/
- Flighty: https://developer.apple.com/news/?id=970ncww4
- Linear's glass material: https://linear.app/now/linear-liquid-glass
- Duolingo characters: https://blog.duolingo.com/world-character-visemes/
- Airbnb 2025 redesign: https://www.itsnicethat.com/articles/airbnb-app-redesign-140525
- Robinhood identity: https://robinhood.com/us/en/newsroom/a-new-visual-identity
- Spotify design system: https://www.designsystems.com/how-spotifys-design-system-goes-beyond-platforms/
- SwiftUI springs: https://developer.apple.com/documentation/swiftui/animation/spring(duration:bounce:blendduration:)
- Material 3 in Compose, tokens and motion: https://developer.android.com/develop/ui/compose/designsystems/material3 and https://github.com/androidx/androidx/tree/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens and https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md
- Material 3 Expressive: https://blog.google/products/android/material-3-expressive-android-wearos-launch/ and https://design.google/library/expressive-material-design-google-research and https://developer.android.com/jetpack/androidx/releases/compose-material3
- Android haptics and Live Updates: https://developer.android.com/develop/ui/views/haptics/haptics-principles and https://developer.android.com/develop/ui/views/notifications/live-update
- Material Symbols: https://developers.google.com/fonts/docs/material_symbols
- Squircles: https://www.figma.com/blog/desperately-seeking-squircles/
- OKLCH: https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl
- Nielsen Norman Group: https://www.nngroup.com/articles/animation-duration/ and https://www.nngroup.com/articles/skeleton-screens/ and https://www.nngroup.com/articles/response-times-3-important-limits/

**US rules**
- FTC fee rule FAQ: https://www.ftc.gov/business-guidance/resources/rule-unfair-or-deceptive-fees-frequently-asked-questions
- FTC delivery-fee advance notice: https://www.govinfo.gov/content/pkg/FR-2026-04-16/html/2026-07473.htm
- FTC v. Grubhub order: https://www.ftc.gov/system/files/ftc_gov/pdf/013_2024-12-31_grubhub_stipulated_order.pdf
- FTC v. Instacart order: https://www.ftc.gov/system/files/ftc_gov/pdf/Instacart-StipulatedOrder.pdf
- California (code mirror): https://california.public.law/codes/civil_code_section_1770 and https://california.public.law/codes/business_and_professions_code_section_22599.1 and https://california.public.law/codes/civil_code_section_1632
- Minnesota: https://www.revisor.mn.gov/statutes/cite/325D.44
- Colorado: https://leg.colorado.gov/bills/hb25-1090 and https://leg.colorado.gov/bills/hb24-1129
- State summaries: https://www.bakerlaw.com/insights/2025-year-in-review-junk-fee-laws/ and https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/junk-fees-summer-2026-roundup-part-1-illinois-nyc-and-dc
- New York City tipping laws: https://intro.nyc/local-laws/2025-107 and https://intro.nyc/local-laws/2025-108
- New York City worker rules: https://nyc.gov/site/dca/workers/workersrights/food-delivery-worker-laws-faqs.page and https://www.nyc.gov/site/dca/businesses/Delivery-Apps-Requirements.page
- Seattle rates (via a posted notice): https://www.uber.com/us/en/blog/app-based-worker-notice-of-rights-seattle/
- WCAG 2.2: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- DOJ Title II date change: https://www.govinfo.gov/content/pkg/FR-2026-04-20/html/2026-07663.htm
- Apple accessibility labels: https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/
- Android font scaling: https://developer.android.com/about/versions/14/features
- Text expansion: https://www.w3.org/International/articles/article-text-size
- App Store review guidelines: https://developer.apple.com/app-store/review/guidelines/
- Google Play account deletion: https://support.google.com/googleplay/android-developer/answer/13327111

**Flutter**
- Releases: https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json and https://docs.flutter.dev/release/whats-new
- Impeller: https://docs.flutter.dev/perf/impeller
- Release posts: https://flutter.dev/blog/whats-new-in-flutter-3-29 and -3-32, -3-41, -3-44, -3-47, -3-50
- Material and Cupertino decoupling: https://docs.flutter.dev/release/breaking-changes/material-ui-and-cupertino-ui.md
- Liquid Glass tracking issue: https://github.com/flutter/flutter/issues/170310
- Android refresh-rate issue: https://github.com/flutter/flutter/issues/160952
- Shaders: https://docs.flutter.dev/ui/design/graphics/fragment-shaders
- Backdrop filters: https://api.flutter.dev/flutter/widgets/BackdropFilter-class.html and https://api.flutter.dev/flutter/widgets/BackdropGroup-class.html
- Springs: https://api.flutter.dev/flutter/physics/SpringDescription-class.html
- Predictive back: https://docs.flutter.dev/platform-integration/android/predictive-back
- Platform views: https://docs.flutter.dev/platform-integration/android/platform-views
- Performance: https://docs.flutter.dev/perf/best-practices
- Rive: https://rive.app/docs/runtimes/flutter/flutter and https://rive.app/docs/runtimes/runtime-sizes.md
- Packages: the pub.dev page of each package in section 7.5, at https://pub.dev/packages/NAME. `wolt_modal_sheet`, `phosphor_flutter` and `flutter_svg` versions were re-read on 9 Dec 2026.

**Fonts and icons**
- Google Fonts metadata, per family: https://raw.githubusercontent.com/google/fonts/main/ofl/SLUG/METADATA.pb
- OFL FAQ: https://openfontlicense.org/ofl-faq/
- Inter: https://rsms.me/inter/ ; Manrope: https://github.com/googlefonts/manrope ; Plus Jakarta Sans: https://github.com/tokotype/PlusJakartaSans ; Space Grotesk: https://github.com/floriankarsten/space-grotesk ; Public Sans: https://github.com/uswds/public-sans
- Fontshare licence: https://www.fontshare.com/licenses/itf-ffl
- Icon sets: https://github.com/phosphor-icons/core , https://lucide.dev/ , https://github.com/tabler/tabler-icons , https://github.com/google/material-design-icons , https://github.com/iconoir-icons/iconoir , https://github.com/hugeicons/hugeicons , https://raw.githubusercontent.com/Remix-Design/RemixIcon/master/License , https://www.figma.com/community/file/1166831539721848736 (Solar)

**Sites that blocked automated access (HTTP 403, 404 or 429)**
- about.doordash.com, help.doordash.com, dasher.doordash.com, merchants.doordash.com, developer.doordash.com
- medium.com (Swiggy, Deliveroo and Just Eat Takeaway design posts)
- support.toasttab.com, riders.deliveroo.co.uk, help.deliveroo.com, helpdesk.tryotter.com, tock.zendesk.com, toogoodtogo.com
- seattle.gov, mass.gov, oag.ca.gov, leginfo.legislature.ca.gov, federalregister.gov
- m3.material.io (would not render), androidauthority.com, businesswire.com

**Glass research (read 9 Dec 2026)**
- Apple HIG, Materials: https://developer.apple.com/design/human-interface-guidelines/materials
- Apple, Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- Apple, Applying Liquid Glass to custom views: https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views
- Apple WWDC25 sessions 219, 323 and 356: https://developer.apple.com/videos/play/wwdc2025/219/ , https://developer.apple.com/videos/play/wwdc2025/323/ , https://developer.apple.com/videos/play/wwdc2025/356/
- Nielsen Norman Group, Glassmorphism: https://www.nngroup.com/articles/glassmorphism/
- Infinum on iOS 26 accessibility: https://infinum.com/blog/apples-ios-26-liquid-glass-sleek-shiny-and-questionably-accessible/
- iOS 27 changes (press): https://9to5mac.com/2026/06/12/ios-27-fixes-liquid-glass-and-not-just-with-a-slider/
- Six Colors on transparency and contrast settings: https://sixcolors.com/post/2025/11/soaping-up-liquid-glass-less-transparency-more-contrast/
- Glassmorphism background and light-mode guidance (blogs): https://hype4.academy/articles/design/glassmorphism-in-user-interfaces , https://webflow.com/blog/glassmorphism , https://blog.logrocket.com/ux-design/what-is-glassmorphism
- Toast KDS overview: https://intercom.help/toast-central/en/articles/9623805-new-kds-experience-overview
- App Store listings inspected for materials: DoorDash, Uber Eats, Instacart, Gopuff, Wolt, Kroger, Starbucks, Uber, Lyft, Airbnb (apps.apple.com/us)
- Flutter Liquid Glass branch: https://github.com/flutter/packages/tree/liquid_glass
- liquid_glass_renderer README and performance audit: https://github.com/whynotmake-it/flutter_liquid_glass/blob/main/packages/liquid_glass_renderer/README.md , https://github.com/whynotmake-it/flutter_liquid_glass/blob/main/packages/liquid_glass_renderer/example/tool/results/performance-audit.md
- liquid_glass_widgets performance and platform notes: https://github.com/sdegenaar/liquid_glass_widgets/blob/main/docs/PERFORMANCE.md , https://github.com/sdegenaar/liquid_glass_widgets/blob/main/docs/PLATFORM_SUPPORT.md
- Flutter BackdropFilter API: https://api.flutter.dev/flutter/widgets/BackdropFilter-class.html
