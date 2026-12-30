/** The English messages the app itself shows, under the `app` key. */
export const appMessages = {
  // The build writes the name, description, title and shortcuts into
  // index.html and the web manifest; see src/build/localized-metadata.ts.
  name: 'Inventory',
  shortName: 'Inventory',
  description:
    'Mark the ingredients and tools in your kitchen to see which recipes are ready. No account needed; data stays in this browser.',
  documentTitle: 'Inventory | Cook with what you have',
  shortcuts: {
    home: 'Home',
    ingredients: 'Ingredients',
    recipes: 'Recipes',
    mealPlan: 'Meal plan',
  },
  errors: {
    databaseUnavailable: 'The local inventory database could not be opened.',
    recipeBookNotFound: 'Recipe book not found.',
    recipeBookChapterNotFound: 'Recipe book chapter not found.',
    // The not-found pages' names in the browser tab.
    recipeBookNotFoundTitle: 'Recipe book not found',
    recipeBookChapterNotFoundTitle: 'Recipe book chapter not found',
  },
  search: {
    title: 'Search',
    description:
      'Find recipes, ingredients, tools, leftovers, locations, and cookbooks.',
    formLabel: 'Inventory search',
    inputLabel: 'Search inventory',
    results: 'Search results',
    summary_one: '{{count}} result for <strong>{{query}}</strong>',
    summary_other: '{{count}} results for <strong>{{query}}</strong>',
    noMatchesTitle: 'No matches found',
    noMatchesHint: 'Try a name, category, tag, room, or storage location.',
    emptyTitle: 'Search everything',
    emptyHint: 'Enter a term to search your inventory and recipe catalog.',
    detail: '{{category}} · {{location}}',
    leftoverDetail: '{{quantity}} {{unit}} · {{storage}}',
    storage: {
      fridge: 'fridge',
      freezer: 'freezer',
    },
    kinds: {
      recipe: {
        label: 'Recipe',
        heading: 'Recipes',
        results: 'Recipe results',
      },
      ingredient: {
        label: 'Ingredient',
        heading: 'Ingredients',
        results: 'Ingredient results',
      },
      tool: { label: 'Tool', heading: 'Tools', results: 'Tool results' },
      leftover: {
        label: 'Leftover',
        heading: 'Leftovers',
        results: 'Leftover results',
      },
      location: {
        label: 'Location',
        heading: 'Locations',
        results: 'Location results',
      },
      cookbook: {
        label: 'Cookbook',
        heading: 'Cookbooks',
        results: 'Cookbook results',
      },
    },
  },
  install: {
    eyebrow: 'Use it anywhere',
    title: 'Install Inventory',
    description:
      'Keep using Inventory on the web, or install it for quicker access in its own window.',
    statusHeading: 'Install on this device',
    installed: 'Inventory is installed on this device.',
    installing:
      'Installation requested. Inventory will confirm when it is installed.',
    promptDescription:
      'Install Inventory in its own window for quick access from your taskbar or Dock.',
    installButton: 'Install Inventory',
    iosManual:
      'In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.',
    macSafariManual:
      'In Safari, choose <strong>File</strong>, then <strong>Add to Dock</strong>.',
    browserManual:
      'Open your browser menu and choose <strong>Install Inventory</strong> or <strong>Add to Home Screen</strong>.',
    platforms: {
      windowsHeading: 'Windows',
      windows:
        'Open Inventory in Microsoft Edge or Google Chrome, then use <strong>Install Inventory</strong> on this page or in the browser menu. You can pin the installed app to the taskbar.',
      macosHeading: 'macOS',
      macos:
        'In Safari, choose <strong>File > Add to Dock</strong>. In Chrome or Edge, choose <strong>Install Inventory</strong> from the browser menu.',
      iosHeading: 'iPhone and iPad',
      ios: 'Open Inventory in Safari, tap <strong>Share</strong>, then tap <strong>Add to Home Screen</strong>. Inventory will launch from its own home-screen icon.',
    },
    dataNote:
      'Inventory is local-first. Data saved without account sync belongs to this browser or installed app and can be removed by clearing its site data.',
  },
  settings: {
    eyebrow: 'Local-first',
    title: 'Settings',
    description:
      'Inventory data is stored in this browser first, with optional account-backed sync when the app is configured for the API.',
    aboutHeading: 'About this application',
    aboutMatching:
      'Inventory uses strict matching: every required ingredient must be available and every required cooking tool must be owned. Optional ingredients never block a recipe.',
    aboutSync:
      'Cloud synchronization is optional. Clearing site data will remove the local guest inventory and any unsynced account changes on this device.',
    installHeading: 'Install Inventory',
    resetHeading: 'Reset local data',
    resetDescription:
      'Restore the starter catalog and delete custom recipes and leftovers.',
    resetButton: 'Reset inventory',
    resetConfirm: 'Reset all ingredients, tools, and recipes on this device?',
  },
  // The old address's last release shows this above every page; see
  // src/app/moved-notice.tsx.
  moved: {
    headline: 'Inventory has moved to <site>{{address}}</site>.',
    details:
      'Your inventory stays in this browser, at this address. To keep it, <backup>back it up here</backup> and restore it at the new address. This address stops serving the app on <date>{{date}}</date>.',
  },
  backup: {
    heading: 'Back up and restore',
    description:
      "Save everything in this browser's inventory to a file, or replace it with a backup you saved. Use a backup to move your inventory to another browser, device, or web address.",
    excluded: 'Backups leave out your theme and any cloud sync settings.',
    accountInventory:
      "You're using your account's inventory, which isn't in backups: the Inventory API keeps it, so sync to save your changes there. Backing up and restoring use this browser's own inventory, and switch to it.",
    backupButton: 'Back up all data',
    restoreButton: 'Restore from backup',
    saved: 'Your backup is downloading as <file>{{fileName}}</file>.',
    reviewHeading: 'Replace your inventory?',
    review: 'This backup was made on {{date}} and holds {{summary}}.',
    replaceWarning:
      "Restoring it replaces everything in this browser's inventory, and can't be undone. Back up first if you might want your current inventory again.",
    replaceButton: 'Replace inventory',
    cancelButton: 'Cancel',
    restored: 'Restored the backup made on {{date}}.',
    cancelled: 'Restore cancelled. Your inventory is unchanged.',
    noRecords: 'no records',
    records: {
      ingredient_one: '{{count}} ingredient',
      ingredient_other: '{{count}} ingredients',
      tool_one: '{{count}} tool',
      tool_other: '{{count}} tools',
      recipe_one: '{{count}} recipe',
      recipe_other: '{{count}} recipes',
      recipeBook_one: '{{count}} recipe book',
      recipeBook_other: '{{count}} recipe books',
      leftover_one: '{{count}} leftover',
      leftover_other: '{{count}} leftovers',
      location_one: '{{count}} location',
      location_other: '{{count}} locations',
      mealPlanEntry_one: '{{count}} meal plan entry',
      mealPlanEntry_other: '{{count}} meal plan entries',
      mealPlanCandidate_one: '{{count}} meal plan candidate',
      mealPlanCandidate_other: '{{count}} meal plan candidates',
    },
    errors: {
      malformed:
        "This file isn't an Inventory backup. Your inventory is unchanged.",
      otherApp:
        "This backup was made by <app>{{app}}</app>, not Inventory, so it can't be restored here. Your inventory is unchanged.",
      newerSchema:
        'This backup was made by a newer version of Inventory. Update the app, then restore it. Your inventory is unchanged.',
      invalidRecords:
        "This backup is damaged, so it can't be restored. Your inventory is unchanged.",
      readFailed: "The file couldn't be read. Your inventory is unchanged.",
      backupFailed: "The backup couldn't be made. Try again.",
      restoreFailed:
        "The backup couldn't be restored. Check your inventory, then try again.",
    },
  },
  sync: {
    heading: 'Cloud sync',
    configuredDescription:
      'Connect this browser to the configured Inventory API at <code>{{url}}</code>. The app remains local-first: edits are saved locally first, then pushed when you sync.',
    apiUrlLabel: 'API base URL',
    accessTokenLabel: 'Access token',
    accessTokenHint:
      "This browser doesn't save the token. Enter it again after the page reloads.",
    syncButton: 'Connect and sync',
    syncingButton: 'Syncing...',
    previewImportButton: 'Preview guest import',
    confirmImportButton: 'Confirm import',
    cancelImportButton: 'Cancel import',
    localRecords: 'Local records ready to import: {{summary}}.',
    existingRecords:
      'Local records already in your account, which the import leaves unchanged: {{summary}}.',
    joinedRecords:
      'Local records already in your account that the import adds to the recipe books it copies: {{summary}}.',
    cloudRecords: 'Cloud records already present: {{summary}}.',
    importConflicts_one:
      "Your account has a different record named {{names}}, so the import can't tell them apart. Rename the local one or the one in your account, then preview the import again.",
    importConflicts_other:
      "Your account has different records named {{names}}, so the import can't tell them apart. Rename the local ones or the ones in your account, then preview the import again.",
    noRecords: 'none',
    status: {
      connecting: 'Connecting to the Inventory API...',
      syncing: 'Syncing local changes and pulling remote updates...',
      preparingImport: 'Preparing local inventory import preview...',
      reviewImport: 'Review the import preview before copying local data.',
      nothingToImport:
        'Your account already has every local record, so there is nothing to import.',
      importing: 'Copying local inventory into your account...',
      importCancelled:
        'Import cancelled. Your local guest inventory is unchanged.',
    },
    localChanges_one: '{{count}} local change',
    localChanges_other: '{{count}} local changes',
    remoteChanges_one: '{{count}} remote change',
    remoteChanges_other: '{{count}} remote changes',
    summary:
      'Synced inventory: pushed $t(app.sync.localChanges, { "count": {{pushed}} }) and pulled $t(app.sync.remoteChanges, { "count": {{pulled}} }).',
    importSummary:
      'Import complete. Synced inventory: pushed $t(app.sync.localChanges, { "count": {{pushed}} }) and pulled $t(app.sync.remoteChanges, { "count": {{pulled}} }).',
    records: {
      ingredient_one: '{{count}} ingredient',
      ingredient_other: '{{count}} ingredients',
      tool_one: '{{count}} tool',
      tool_other: '{{count}} tools',
      recipe_one: '{{count}} recipe',
      recipe_other: '{{count}} recipes',
      recipeBook_one: '{{count}} recipe book',
      recipeBook_other: '{{count}} recipe books',
      leftover_one: '{{count}} leftover',
      leftover_other: '{{count}} leftovers',
      location_one: '{{count}} location',
      location_other: '{{count}} locations',
      mealPlanEntry_one: '{{count}} meal plan entry',
      mealPlanEntry_other: '{{count}} meal plan entries',
      mealPlanCandidate_one: '{{count}} meal plan candidate',
      mealPlanCandidate_other: '{{count}} meal plan candidates',
      other_one: '{{count}} other record',
      other_other: '{{count}} other records',
    },
    syncFailed: 'Inventory sync failed.',
    importFailed: 'Inventory import failed.',
    clientErrors: {
      missingApiUrl: 'Enter the Inventory API URL before syncing.',
      missingAccessToken: 'Enter an access token before syncing.',
      accountNotConnected: 'Connect an account before syncing inventory.',
      partitionClosed: 'The account partition was closed during sync.',
    },
    errors: {
      authentication_required:
        'The Inventory API did not accept your access token. Check it and try again.',
      forbidden: 'This account or device is not allowed to sync.',
      validation_failed: 'The Inventory API rejected the sync request.',
      unsupported_schema_version:
        "This version of Inventory can't sync with the Inventory API. Update the app and try again.",
      batch_too_large: 'Too many changes were sent at once. Try again.',
      rate_limited: 'Too many sync requests. Wait a moment and try again.',
      service_unavailable:
        'The Inventory API is unavailable right now. Try again later.',
      internal_error:
        'The Inventory API had an unexpected problem. Try again later.',
    },
    validation: {
      appendProblem: '{{message}} {{problem}}',
      atPath: '{{path}}: {{problem}}',
      object_required: 'Expected an object.',
      array_required: 'Expected a list.',
      string_required: 'Expected text.',
      non_empty_string_required: "Expected text that isn't empty.",
      string_or_null_required: 'Expected text or nothing.',
      boolean_required: 'Expected true or false.',
      positive_integer_required: 'Expected a whole number above zero.',
      positive_integer_string_required:
        'Expected a whole number above zero, written as text.',
      non_negative_integer_required:
        'Expected zero or a whole number above zero.',
      unsupported_entity_type: "This record type isn't supported.",
      unsupported_schema_version:
        "This schema version isn't supported. Expected {{expected}}.",
      invalid_operation: 'Expected put or delete.',
      invalid_payload: 'Expected a valid {{expected}} record.',
      null_payload_required: "A deleted record can't have a payload.",
      entity_id_mismatch: "The record ID doesn't match the payload ID.",
      device_id_mismatch:
        "The device ID doesn't match the request's device ID.",
      missing_reference: "Refers to {{expected}}, which doesn't exist.",
    },
  },
  // The accessibility statement page around docs/accessibility.md, which
  // stays in English; see src/statement.ts.
  statement: {
    documentTitle: 'Accessibility statement | Inventory',
    description:
      "How accessible Inventory is, what it checks, what doesn't work yet and how to report a barrier.",
    backLink: 'Back to Inventory',
  },
};
