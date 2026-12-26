# 0010: Store preset values as keys, not English text

- Status: Proposed
- Date: 2026-12-26
- Supersedes: None
- Superseded by: None

## Context

Ingredient, tool and recipe categories, location names and rooms are free
text, and the app offers presets for them: categories such as Dairy and
Cookware, rooms such as Kitchen, and the starter locations Fridge, Freezer
and Pantry. The app stored a preset as its English name, so it showed in
English in every language, and code compared English text to find the
Containers category, the Freezer location and the location a leftover's
storage area links to. The app also gave missing values English defaults:
the Other category, the Unclassified room and the Unassigned location.

The wintermuted internationalization standard (`i18n/STANDARD.md` in
wintermuted/corpo) asks for all user-facing text to come from the catalog,
while text the user typed shows as typed and is marked `translate="no"`.
[ADR 0009](./0009-share-one-i18next-setup.md) keeps catalog text in the UI
libraries, and `libs/domain` stays framework-independent and has no
catalog.

## Decision

- Store a preset as a key, `preset:<field>.<id>`, such as
  `preset:location.fridge` or `preset:recipeCategory.sideDish`. The fields
  are `ingredientCategory`, `toolCategory`, `recipeCategory`, `room` and
  `location`. Text the user typed is stored as typed.
- `libs/domain` owns the preset ids in `presetIds`, and the helpers that
  build, recognize and compare keys. The defaults Other, Unclassified and
  Unassigned are presets too.
- `libs/ui` owns the catalog text, under `ui.presets.<field>.<id>`, and
  `presetText`, `usePresetText`, `userTextProps` and `PresetText`, which show
  a preset's catalog text, or typed text marked `dir="auto"` and
  `translate="no"`. They recognize the key's shape, so `libs/ui` doesn't
  depend on `libs/domain`. An app test checks that the two lists of ids
  match.
- IndexedDB version 12 rewrites stored presets as keys. A category or room
  becomes a key only when it is exactly the preset's English name, so
  different spelling the user typed, such as `dairy`, stays as typed. A
  location name, and the Containers tool category, become keys when their
  normalized names match, because the app already treated those as the same
  location or category. The upgrade keeps each record's `updatedAt` and
  doesn't queue a sync change.
- Saving keeps storing keys: data-access turns a preset's English name into
  its key, and the editors turn the active language's text for a preset back
  into its key, so retyping a preset's label doesn't make a second value.
- Records from the sync API pass through the same mapping, so an older client
  that sends English names still stores keys.
- Book categories, the starter ingredient categories Protein and Frozen, and
  starter recipe categories such as Main dish have no presets. They stay
  English text, shown as typed.

## Consequences

- Presets show in the reader's language everywhere, including search, sorting
  and the page check in the pseudo-locales, which now covers them.
- Code compares keys, not English names, to find the Containers category, the
  Freezer location and a leftover's storage location.
- Adding a preset means adding its id to `presetIds` and its English text to
  `ui.presets`. Renaming a preset's text changes no stored data.
- An older client that receives a key from a newer one shows the key itself.
  Sync isn't deployed, so no client is affected.
- Records that a user typed with a preset's exact English name become that
  preset, and show translated. This is the only text the upgrade changes.
