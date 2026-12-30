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
- 12 types of clothes to start with, plus Everything. Settings can add, rename, reorder, combine and delete types, and choose which use the hamper. Clothes are hung on racks of at most 15, never worn and least recently worn first. Racks can be grouped by home, color, type, last worn, rotation, fit, or not at all.
- Kinds inside a type, such as Jeans, Sweatpants and Golf Pants inside Pants. They are chosen at the top of the tab and edited in Settings.
- A hamper button on the right shows what needs washing, by type. Its washing machine marks everything at the current home clean.
- Items with photo, type, optional kind, color, brand, optional description, fit, home and gift giver, plus times worn, dates worn and past homes. A basic color is suggested from the photo.
- An outfit bar that logs today or a past day as Everyday or Elevated and fills in the last Pants and Shoes. Saved fits, outfit history, hamper and "I did the wash", moving, duplicating, "No longer have", backup and restore.

**Limits**
- One `index.html` with no framework or build step, meant for GitHub Pages. Supabase handles sign-in, data and private photos.
- Free services only. No AI, weather or anything else that costs money.
- Clothes and photos go only to the owner's own Supabase project, never to another company's service.
- Needs a connection. Nothing shows as saved until the database confirms it.
- Photos vary: phone pictures on different backgrounds, shrunk to 1000 pixels, with 480-pixel copies for the cards. An item may have no photo.
- The code is meant for a public repository, so no personal data goes in any committed file.

**Words the app uses**
- **Type:** a kind of clothing, such as Hoodies. The code and database call it a category.
- **Rotation:** wearing every piece of a type at a home once before repeating.
- **Hamper:** worn since its last wash. Pants, shoes, ties and accessories start out of it. Settings can change that for each type.
- **Fit:** a saved outfit. The same word also labels an item's cut (loose, standard, tight).
- **Home:** a place where clothes are kept.

## Brand Commitments

- The name is "Closet".
- The owner's binding request: "cool and unique features that present the information and clothes in a way thats not typical for a website. it can have a relatively simple and standard layout but should have some movement and flow".

**The look:** a real, well-lit walnut closet. Clothes hang as cream photo cards from wooden hangers on steel bars, under shelves with a warm light. Marcellus for names and headings, Jost for the rest. Saving an outfit sweeps ribbons of the day's own clothes across the screen.

## Evidence on Hand

- `docs/designs/closet.md`: the full plan and rules. `docs/designs/closet-look.md`: the design. Both are kept out of the repository.
- `index.html`: the working app.
- `test.js`: tests for the rules and saving.
- `assets/`: the walnut, hanger and woven basket pictures and both fonts, with their licenses.
- No real clothing photos or logo yet. Do not present made-up clothes as the owner's.

## Product Principles

1. **Logging stays under a minute.** No visual idea may make recording an outfit slower.
2. **Show clothes in an unexpected way, inside a layout that is easy to use.** Movement and flow belong in how clothes and information appear.
3. **Private and free.** Turn down any idea that needs a paid service or sends clothes or photos elsewhere.
4. **The log is the truth.** Wears, hamper and rotation always come from it, and the app never claims something is saved when it is not.
