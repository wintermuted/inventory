import {
  exportInventoryBackup,
  getActiveInventoryPartition,
  restoreInventoryBackup,
  type InventoryBackup,
  type InventoryPartition,
} from '@inventory/data-access';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BackupSettings } from './backup-settings';

vi.mock('@inventory/data-access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@inventory/data-access')>()),
  exportInventoryBackup: vi.fn(),
  getActiveInventoryPartition: vi.fn(() => ({ kind: 'guest' })),
  restoreInventoryBackup: vi.fn(async () => undefined),
}));

const backup: InventoryBackup = {
  app: 'inventory',
  schemaVersion: 1,
  exportedAt: '2027-01-04T09:30:00.000Z',
  data: {
    ingredients: [
      {
        id: 'ingredient-runner-beans',
        name: 'Runner beans',
        normalizedName: 'runner beans',
        category: 'Beans',
        location: 'Garden shed',
        imageUrl: null,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: 'g',
        quantity: null,
        remainingQuantity: null,
        defrostTimeMinutes: null,
        notes: '',
        inKitchen: true,
        present: true,
        source: 'custom',
        updatedAt: '2027-01-04T09:00:00.000Z',
      },
    ],
    tools: [],
    recipes: [],
    recipeBooks: [],
    leftovers: [],
    locations: [],
    mealPlanEntries: [],
    mealPlanCandidates: [],
    metadata: [{ key: 'starter-catalog-version', value: '37' }],
  },
};

/**
 * Renders the section on Settings, or at another address such as
 * `/settings#backup`, with a spy for its inventory change callback.
 */
function renderSection(address = '/settings') {
  const onInventoryChange = vi.fn(async () => undefined);
  const { container } = render(
    <MemoryRouter initialEntries={[address]}>
      <BackupSettings onInventoryChange={onInventoryChange} />
    </MemoryRouter>
  );
  const fileInput =
    container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!fileInput) {
    throw new Error('The section has no file input.');
  }
  return { onInventoryChange, fileInput };
}

/** Chooses a file with the given contents in the section's file input. */
async function chooseFile(fileInput: HTMLInputElement, contents: unknown) {
  const file = new File([JSON.stringify(contents)], 'backup.json', {
    type: 'application/json',
  });
  await act(async () => {
    fireEvent.change(fileInput, { target: { files: [file] } });
  });
}

describe('BackupSettings', () => {
  afterEach(() => {
    vi.mocked(exportInventoryBackup).mockReset();
    vi.mocked(restoreInventoryBackup).mockClear();
    vi.mocked(getActiveInventoryPartition).mockImplementation(() => ({
      kind: 'guest',
    }));
    vi.restoreAllMocks();
  });

  it('takes focus when a link opens it at #backup, and only then', async () => {
    renderSection('/settings#backup');
    const section = screen.getByRole('region', { name: 'Back up and restore' });
    await waitFor(() => expect(document.activeElement).toBe(section));
    section.blur();

    renderSection('/settings');
    await act(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(0)))
    );
    expect(document.activeElement).toBe(document.body);
  });

  it("says an account's inventory isn't backed up while it's active", async () => {
    let partition: InventoryPartition = {
      kind: 'account',
      accountId: 'account-1',
    };
    vi.mocked(getActiveInventoryPartition).mockImplementation(() => partition);
    vi.mocked(exportInventoryBackup).mockImplementation(async () => {
      partition = { kind: 'guest' };
      return backup;
    });
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:backup'),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      () => undefined
    );
    const note =
      "You're using your account's inventory, which isn't in backups: the Inventory API keeps it, so sync to save your changes there. Backing up and restoring use this browser's own inventory, and switch to it.";
    renderSection();
    expect(screen.getByText(note)).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Back up all data' }));
    });

    expect(screen.queryByText(note)).toBeNull();
  });

  it('downloads a backup named for the day and says its file name', async () => {
    vi.mocked(exportInventoryBackup).mockResolvedValue(backup);
    const createObjectURL = vi.fn((_file: Blob) => 'blob:backup');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      downloads.push(`${this.download} ${this.href}`);
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 5, 8, 0));
    const { onInventoryChange } = renderSection();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Back up all data' }));
    });
    vi.useRealTimers();

    expect(downloads).toEqual(['inventory-backup-2027-01-05.json blob:backup']);
    const file = createObjectURL.mock.calls[0]?.[0];
    expect(JSON.parse((await file?.text()) ?? '')).toEqual(backup);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe(
      'Your backup is downloading as inventory-backup-2027-01-05.json.'
    );
    expect(status.querySelector('bdi')?.getAttribute('translate')).toBe('no');
    expect(onInventoryChange).toHaveBeenCalledOnce();
  });

  it('replaces the inventory only after the reader reviews the backup', async () => {
    const { onInventoryChange, fileInput } = renderSection();

    await chooseFile(fileInput, backup);

    const review = screen.getByRole('group', {
      name: 'Replace your inventory?',
    });
    expect(review.textContent).toContain('and holds 1 ingredient.');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Replace your inventory?' })
    );
    expect(restoreInventoryBackup).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Replace inventory' })
      );
    });

    expect(restoreInventoryBackup).toHaveBeenCalledWith(backup);
    expect(onInventoryChange).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(
      /^Restored the backup made on .+\.$/
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Restore from backup' })
    );
  });

  it('leaves the inventory alone when the reader cancels', async () => {
    const { onInventoryChange, fileInput } = renderSection();

    await chooseFile(fileInput, backup);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(restoreInventoryBackup).not.toHaveBeenCalled();
    expect(onInventoryChange).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(
      'Restore cancelled. Your inventory is unchanged.'
    );
  });

  it("refuses another app's backup in catalog text that isolates its name", async () => {
    const { fileInput } = renderSection();

    await chooseFile(fileInput, { ...backup, app: 'sub-killer' });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(
      "This backup was made by sub-killer, not Inventory, so it can't be restored here. Your inventory is unchanged."
    );
    expect(alert.querySelector('bdi')?.getAttribute('translate')).toBe('no');
    expect(screen.queryByRole('group')).toBeNull();
    expect(restoreInventoryBackup).not.toHaveBeenCalled();
  });
});
