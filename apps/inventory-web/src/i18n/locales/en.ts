import { uiMessages } from '@inventory/ui';
import { inventoryMessages } from '@inventory/feature-inventory';
import { recipesMessages } from '@inventory/feature-recipes';
import { appMessages } from './app';

/**
 * The English catalog for the `translation` namespace. Each UI library owns
 * the messages under its key; the app owns `app`.
 */
const en = {
  app: appMessages,
  ui: uiMessages,
  inventory: inventoryMessages,
  recipes: recipesMessages,
};

export default en;
