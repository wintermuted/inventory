import { detailsMessages } from './details.en';
import { listMessages } from './list.en';

/**
 * The English messages of @inventory/feature-inventory, under the `inventory`
 * key of the `translation` namespace. The app adds them to its catalog.
 */
export const inventoryMessages = {
  ...listMessages,
  details: detailsMessages,
};
