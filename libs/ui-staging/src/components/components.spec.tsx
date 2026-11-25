import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Breadcrumbs,
  ErrorState,
  FilterPanel,
  LoadingState,
  PageHeader,
  PreviewImage,
} from '../index';

afterEach(cleanup);

describe('context-free presentation', () => {
  it('renders consumer copy, icons, and actions without a router', () => {
    render(
      <>
        <PageHeader
          title="Documents"
          icon={<span aria-hidden="true">D</span>}
          action={<button type="button">Create document</button>}
        />
        <LoadingState message="Reading documents" />
        <ErrorState
          title="Connection lost"
          message="Cannot read documents"
          recovery={<a href="/retry">Retry</a>}
        />
      </>
    );
    expect(screen.getByRole('heading', { name: 'Documents' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Create document' })
    ).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Reading documents');
    expect(screen.getByRole('alert').textContent).toContain('Connection lost');
    expect(
      screen.getByRole('link', { name: 'Retry' }).getAttribute('href')
    ).toBe('/retry');
  });

  it('supports native links and a consumer link adapter', () => {
    const items = [
      { id: 'home', label: 'Library', href: '/library' },
      { id: 'document', label: 'Notes' },
    ];
    const { rerender } = render(<Breadcrumbs items={items} label="Trail" />);
    expect(
      screen.getByRole('link', { name: 'Library' }).getAttribute('href')
    ).toBe('/library');
    expect(screen.queryByRole('link', { name: 'Notes' })).toBeNull();
    rerender(
      <Breadcrumbs
        items={items}
        label="Trail"
        renderLink={(item) => <a href={`#${item.id}`}>{item.label}</a>}
      />
    );
    expect(
      screen.getByRole('link', { name: 'Library' }).getAttribute('href')
    ).toBe('#home');
  });

  it('shows a labeled fallback on failure and retries when the source changes', () => {
    const props = {
      alt: 'Document cover',
      fallbackLabel: 'Cover unavailable',
      fallback: <span>No cover</span>,
      fallbackClassName: 'cover-empty',
    };
    const { rerender } = render(<PreviewImage {...props} src="/broken.png" />);
    fireEvent.error(screen.getByRole('img', { name: props.alt }));
    expect(
      screen.getByRole('img', { name: props.fallbackLabel }).className
    ).toBe('cover-empty');
    rerender(<PreviewImage {...props} src="/new.png" />);
    expect(
      screen.getByRole('img', { name: props.alt }).getAttribute('src')
    ).toBe('/new.png');
    rerender(<PreviewImage {...props} src={null} />);
    expect(screen.getByRole('img', { name: props.fallbackLabel })).toBeTruthy();
  });
});

describe('FilterPanel', () => {
  const labels = {
    toggle: 'Refine',
    panel: 'Document controls',
    title: 'Refine documents',
    dismiss: 'Dismiss refinement',
    close: 'Close refinement',
  };

  for (const dismissal of ['escape', 'close', 'scrim'] as const) {
    it(`restores focus after ${dismissal} dismissal and preserves input state`, () => {
      render(
        <FilterPanel
          labels={labels}
          search={<input aria-label="Find documents" />}
          classNames={{ controls: 'controls', controlsOpen: 'open' }}
        >
          <input aria-label="Owner" defaultValue="Ada" />
        </FilterPanel>
      );
      const toggle = screen.getByRole('button', { name: labels.toggle });
      const panel = screen.getByRole('complementary', { name: labels.panel });
      expect(toggle.getAttribute('aria-controls')).toBe(panel.id);
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(toggle);
      expect(panel.classList.contains('open')).toBe(true);
      const input = screen.getByRole('textbox', { name: 'Owner' });
      fireEvent.change(input, { target: { value: 'Grace' } });
      input.focus();
      if (dismissal === 'escape') {
        fireEvent.keyDown(input, { key: 'Escape' });
      } else {
        fireEvent.click(
          screen.getByRole('button', {
            name: dismissal === 'close' ? labels.close : labels.dismiss,
          })
        );
      }
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(panel.classList.contains('open')).toBe(false);
      expect(document.activeElement).toBe(toggle);
      fireEvent.click(toggle);
      expect(
        (screen.getByRole('textbox', { name: 'Owner' }) as HTMLInputElement)
          .value
      ).toBe('Grace');
    });
  }
});
