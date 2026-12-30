# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner. Design only for them. Other users can be considered if that ever happens.

Two jobs matter most:
- **Logging afterward:** on a phone, later that day or week, quickly recording what was already worn.
- **Managing the closet:** mostly on a laptop, adding items, tracking which home they are in and doing the wash.

Choosing what to wear is supported, but it is not the main use.

## Product Purpose

The owner's clothes are spread across several homes. The app keeps track of what is where and what has been worn, so everything gets worn once before anything repeats.

It succeeds when logging an outfit takes under a minute and the closet can be trusted to match real life.

## Positioning

A private closet that works out wears, the hamper and each category's rotation from one outfit log, separately for each home. Nothing needs to be counted or updated by hand.

## Operating Context

- Used on a phone and a laptop. Each stays signed in until the owner signs out.
- Days are often logged late, so past dates are a normal case.
- Clothes are added in batches over several days, each with a photo.
- Washing is done one home at a time.

## Capabilities and Constraints

**What it does**
- 15 category tabs with a photo grid, least recently worn first. Filters by home and by worn or not worn this rotation.
- Items with photo, category, color, brand, fit, home and gift giver, plus times worn, dates worn and past homes. A basic color is suggested from the photo.
- Outfit logging for today or a past day, saved fits, outfit history, hamper and "I did the wash", moving, duplicating, "No longer have", backup and restore.

**Limits**
- One `index.html` with no framework or build step, meant for GitHub Pages. Supabase handles sign-in, data and private photos.
- Free services only. No AI, weather or anything else that costs money.
- Clothes and photos go only to the owner's own Supabase project, never to another company's service.
- Needs a connection. Nothing shows as saved until the database confirms it.
- Photos vary: phone pictures on different backgrounds, shrunk to 1000 pixels, with 300-pixel copies for the grid. An item may have no photo.
- The code is meant for a public repository, so no personal data goes in any committed file.

**Words the app uses**
- **Rotation:** wearing every piece in a category at a home once before repeating.
- **Hamper:** worn since its last wash. Shoes, suits, ties and accessories never enter it.
- **Fit:** a saved outfit. The same word also labels an item's cut (loose, standard, tight).
- **Home:** a place where clothes are kept.

## Brand Commitments

- The name is "Closet".
- The owner's binding request: "cool and unique features that present the information and clothes in a way thats not typical for a website. it can have a relatively simple and standard layout but should have some movement and flow".

**Undecided:** the final look. The current plain style is a placeholder until the basics work. A closet theme with drawers or armoires is an earlier idea, not a decision.

## Evidence on Hand

- `docs/designs/closet.md`: the full plan and rules (kept out of the repository).
- `index.html`: the working app.
- `test.js`: tests for the rules and saving.
- No real clothing photos, logo or other brand assets yet. Do not present made-up clothes as the owner's.

## Product Principles

1. **Logging stays under a minute.** No visual idea may make recording an outfit slower.
2. **Show clothes in an unexpected way, inside a layout that is easy to use.** Movement and flow belong in how clothes and information appear.
3. **Private and free.** Turn down any idea that needs a paid service or sends clothes or photos elsewhere.
4. **The log is the truth.** Wears, hamper and rotation always come from it, and the app never claims something is saved when it is not.
