import {
  Alert,
  Breadcrumbs as SharedBreadcrumbs,
  PageHeader as SharedPageHeader,
  PreviewImage as SharedPreviewImage,
} from '@wintermuted/ui-react';
import { defineAppSwitcher } from '@wintermuted/ui-app-switcher';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChefHat,
  ChevronDown,
  CookingPot,
  House,
  Menu,
  Moon,
  MapPin,
  PackageSearch,
  Search,
  Settings,
  Snowflake,
  ShoppingCart,
  Sun,
  Utensils,
  X,
} from 'lucide-react';
import {
  PropsWithChildren,
  ReactElement,
  ReactNode,
  RefObject,
  createElement,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useFormatters } from '@inventory/i18n';
import { useTranslation } from 'react-i18next';
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { useDocumentTitle } from './document-title';
import { SearchItem, SearchTypeahead } from './search';
import styles from './ui.module.css';

defineAppSwitcher();

const navigation = [
  { to: '/', labelKey: 'ui.navigation.home', icon: ChefHat, end: true },
  {
    to: '/discovery',
    labelKey: 'ui.navigation.discovery',
    icon: PackageSearch,
    end: true,
  },
  {
    to: '/recipes',
    labelKey: 'ui.navigation.recipes',
    icon: BookOpen,
    end: false,
  },
  {
    to: '/meal-plan',
    labelKey: 'ui.navigation.mealPlan',
    icon: CalendarDays,
    end: false,
  },
  {
    to: '/kitchen',
    labelKey: 'ui.navigation.kitchen',
    icon: House,
    end: false,
  },
  {
    to: '/settings',
    labelKey: 'ui.navigation.settings',
    icon: Settings,
    end: false,
  },
] as const;

const mealPlanNavigation = [
  {
    to: '/meal-plan/shopping-list',
    labelKey: 'ui.navigation.shoppingList',
    icon: ShoppingCart,
    end: true,
  },
] as const;

const recipesNavigation = [
  {
    to: '/recipes/my-recipes',
    labelKey: 'ui.navigation.myRecipes',
    icon: ChefHat,
    end: true,
  },
  {
    to: '/recipes/cookbooks',
    labelKey: 'ui.navigation.cookbooks',
    icon: BookOpen,
    end: true,
  },
  {
    to: '/cooking-actions',
    labelKey: 'ui.navigation.cookingWiki',
    icon: BookOpen,
    end: true,
  },
] as const;

const kitchenNavigation = [
  {
    to: '/leftovers',
    labelKey: 'ui.navigation.leftovers',
    icon: Snowflake,
    end: false,
  },
  {
    to: '/ingredients',
    labelKey: 'ui.navigation.ingredients',
    icon: CookingPot,
    end: false,
  },
  { to: '/tools', labelKey: 'ui.navigation.tools', icon: Utensils, end: false },
  {
    to: '/cooking-tools',
    labelKey: 'ui.navigation.cookingToolsWiki',
    icon: BookOpen,
    end: true,
  },
  {
    to: '/locations',
    labelKey: 'ui.navigation.locations',
    icon: MapPin,
    end: false,
  },
] as const;

/** An entry in any of the app's navigation menus. */
type NavigationItem =
  | (typeof navigation)[number]
  | (typeof recipesNavigation)[number]
  | (typeof mealPlanNavigation)[number]
  | (typeof kitchenNavigation)[number];

/** The path of a page that appears in the app's navigation menus. */
export type NavigationPath = NavigationItem['to'];

/**
 * Returns the entry for a page in any of the app's navigation menus, or
 * `undefined` when no menu links to the path.
 */
function findNavigationItem(
  path: NavigationPath | undefined
): NavigationItem | undefined {
  return [
    ...navigation,
    ...recipesNavigation,
    ...mealPlanNavigation,
    ...kitchenNavigation,
  ].find((item) => item.to === path);
}

/** The accent color palettes the user can choose for the app theme. */
export type ThemeFlavor = 'neutral' | 'herb' | 'citrus' | 'tomato' | 'oat';

/** The accessibility statement, `docs/accessibility.md`, on GitHub. */
const STATEMENT_URL =
  'https://github.com/wintermuted/inventory/blob/main/docs/accessibility.md';

const themeFlavors = [
  {
    id: 'neutral',
    labelKey: 'ui.shell.flavors.neutral',
    swatchClass: styles.flavorNeutral,
  },
  {
    id: 'herb',
    labelKey: 'ui.shell.flavors.herb',
    swatchClass: styles.flavorHerb,
  },
  {
    id: 'citrus',
    labelKey: 'ui.shell.flavors.citrus',
    swatchClass: styles.flavorCitrus,
  },
  {
    id: 'tomato',
    labelKey: 'ui.shell.flavors.tomato',
    swatchClass: styles.flavorTomato,
  },
  {
    id: 'oat',
    labelKey: 'ui.shell.flavors.oat',
    swatchClass: styles.flavorOat,
  },
] as const satisfies readonly {
  id: ThemeFlavor;
  labelKey: string;
  swatchClass: string;
}[];

/** Props for {@link AppShell}. */
interface AppShellProps extends PropsWithChildren {
  /** The decorative image URL for the home link, when the host supplies one. */
  brandIconSrc?: string;
  /** The active color scheme, which picks the theme toggle's label. */
  theme: 'light' | 'dark';
  /** The selected theme flavor, shown as pressed in the footer. */
  flavor: ThemeFlavor;
  /** The number of leftovers, shown as a badge on the Leftovers link. */
  leftoverCount: number;
  /** The number of cookable recipes, shown as a badge on the Recipes link. */
  readyRecipeCount: number;
  /** The records offered by the header search. Defaults to none. */
  searchItems?: readonly SearchItem[];
  /**
   * A notice about the whole app, such as that it has moved, shown between the
   * header and the page on every route. Defaults to none.
   */
  notice?: ReactNode;
  /** Called when the user switches between the light and dark themes. */
  onToggleTheme: () => void;
  /** Called when the user picks a theme flavor, with that flavor. */
  onFlavorChange: (flavor: ThemeFlavor) => void;
}

/**
 * Keeps keyboard focus and the end of the page clear of the footer while it's
 * fixed to the bottom of the window.
 *
 * Writes the footer's height in pixels to the root's `--app-footer-block-size`
 * property and keeps it current as the footer wraps. The shell's styles use it
 * for the root's scroll padding and the main region's bottom padding. Also
 * scrolls a newly focused element that the footer still overlaps above it.
 *
 * @param footerRef - The footer element.
 */
function useFooterClearance(footerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) {
      return;
    }
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty(
        '--app-footer-block-size',
        `${footer.getBoundingClientRect().height}px`
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(footer);

    // The scroll padding covers most focus moves, but Chromium leaves a newly
    // focused element where it is once 32px of it shows, so a tall field can
    // stay partly under the footer. Dialogs sit above the footer.
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        footer.contains(target) ||
        target.closest('dialog') ||
        getComputedStyle(footer).position !== 'fixed'
      ) {
        return;
      }
      if (
        target.getBoundingClientRect().bottom >
        footer.getBoundingClientRect().top
      ) {
        target.scrollIntoView({ block: 'nearest' });
      }
    };
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', handleFocusIn);
      root.style.removeProperty('--app-footer-block-size');
    };
  }, [footerRef]);
}

/**
 * Keeps keyboard focus clear of the header while it sticks to the top of the
 * window.
 *
 * Writes the header's height in pixels to the root's `--app-header-block-size`
 * property and keeps it current as the header wraps. The shell's styles use it
 * for the root's scroll padding. Also scrolls a newly focused element that the
 * header still overlaps below it.
 *
 * @param headerRef - The header element.
 */
function useHeaderClearance(headerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const header = headerRef.current;
    if (!header) {
      return;
    }
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty(
        '--app-header-block-size',
        `${header.getBoundingClientRect().height}px`
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);

    // As with the footer, Chromium leaves a newly focused element where it is
    // once 32px of it shows, even under the header. Dialogs and the menu panel
    // sit above the header.
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        header.contains(target) ||
        target.closest('dialog') ||
        !['sticky', 'fixed'].includes(getComputedStyle(header).position) ||
        isInFixedLayer(target)
      ) {
        return;
      }
      if (
        target.getBoundingClientRect().top <
        header.getBoundingClientRect().bottom
      ) {
        target.scrollIntoView({ block: 'nearest' });
      }
    };
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', handleFocusIn);
      root.style.removeProperty('--app-header-block-size');
    };
  }, [headerRef]);
}

/**
 * Returns whether an element or one of its ancestors is fixed to the window,
 * so that scrolling the page can't move it.
 */
function isInFixedLayer(element: Element): boolean {
  for (
    let current: Element | null = element;
    current;
    current = current.parentElement
  ) {
    if (getComputedStyle(current).position === 'fixed') {
      return true;
    }
  }
  return false;
}

/**
 * Shows the app frame around the current page: the header with navigation
 * menus and global search, the mobile menu, and the footer with theme
 * controls and an app switcher. `children` is shown in the main content area.
 *
 * Scrolls to the top on forward navigation, closes open menus when the route
 * changes, opens the search page when the user submits a search, and keeps
 * keyboard focus clear of the sticky header and the fixed footer.
 */
export function AppShell({
  children,
  brandIconSrc,
  theme,
  flavor,
  leftoverCount,
  readyRecipeCount,
  searchItems = [],
  notice,
  onToggleTheme,
  onFlavorChange,
}: AppShellProps) {
  const { t } = useTranslation();
  const { formatNumber } = useFormatters();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const [searchQuery, setSearchQuery] = useState(
    () => new URLSearchParams(search).get('q') ?? ''
  );

  // React Router keeps the window scroll offset across route changes, which on
  // mobile drops you into the middle of the next page. Reset on forward
  // navigation but leave POP alone so browser back restores its own offset.
  useEffect(() => {
    if (navigationType === 'POP') {
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, navigationType]);

  const isFullWidthPage = pathname === '/meal-plan';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRecipesMenuOpen, setIsRecipesMenuOpen] = useState(false);
  const [isMealPlanMenuOpen, setIsMealPlanMenuOpen] = useState(false);
  const [isKitchenMenuOpen, setIsKitchenMenuOpen] = useState(false);
  const menuId = useId();
  const recipesMenuId = useId();
  const mealPlanMenuId = useId();
  const kitchenMenuId = useId();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const recipesMenuToggleRef = useRef<HTMLButtonElement>(null);
  const mealPlanMenuToggleRef = useRef<HTMLButtonElement>(null);
  const kitchenMenuToggleRef = useRef<HTMLButtonElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  useFooterClearance(footerRef);
  const headerRef = useRef<HTMLElement>(null);
  useHeaderClearance(headerRef);

  // Close the menu on navigation so the panel never covers the page the user
  // just asked for.
  useEffect(() => {
    setIsMenuOpen(false);
    setIsRecipesMenuOpen(false);
    setIsMealPlanMenuOpen(false);
    setIsKitchenMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (pathname === '/search') {
      setSearchQuery(new URLSearchParams(search).get('q') ?? '');
    }
  }, [pathname, search]);

  const submitSearch = (query: string) => {
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
  };

  useEffect(() => {
    if (
      !isMenuOpen &&
      !isRecipesMenuOpen &&
      !isMealPlanMenuOpen &&
      !isKitchenMenuOpen
    ) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const shouldRestoreMenuFocus = isMenuOpen;
        const shouldRestoreRecipesFocus = isRecipesMenuOpen;
        const shouldRestoreMealPlanFocus = isMealPlanMenuOpen;
        const shouldRestoreKitchenFocus = isKitchenMenuOpen;
        setIsMenuOpen(false);
        setIsRecipesMenuOpen(false);
        setIsMealPlanMenuOpen(false);
        setIsKitchenMenuOpen(false);
        if (shouldRestoreMenuFocus) {
          menuToggleRef.current?.focus();
        } else if (shouldRestoreRecipesFocus) {
          recipesMenuToggleRef.current?.focus();
        } else if (shouldRestoreMealPlanFocus) {
          mealPlanMenuToggleRef.current?.focus();
        } else if (shouldRestoreKitchenFocus) {
          kitchenMenuToggleRef.current?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isKitchenMenuOpen, isMealPlanMenuOpen, isMenuOpen, isRecipesMenuOpen]);

  const navigationCounts = new Map([
    [
      '/leftovers',
      {
        count: formatNumber(leftoverCount),
        accessibleLabel: t('ui.navigation.leftoverCount', {
          count: leftoverCount,
        }),
      },
    ],
    [
      '/recipes',
      {
        count: formatNumber(readyRecipeCount),
        accessibleLabel: t('ui.navigation.readyRecipeCount', {
          count: readyRecipeCount,
        }),
      },
    ],
  ]);

  const setOpenDesktopMenu = (path: NavigationPath | null) => {
    setIsRecipesMenuOpen(path === '/recipes');
    setIsMealPlanMenuOpen(path === '/meal-plan');
    setIsKitchenMenuOpen(path === '/kitchen');
  };

  const renderNavLink = (
    { to, labelKey, icon: Icon, end }: NavigationItem,
    variant: 'bar' | 'menu'
  ) => {
    const count = navigationCounts.get(to);
    const isKitchenParentActive =
      to === '/kitchen' &&
      kitchenNavigation.some(
        (item) => pathname === item.to || pathname.startsWith(`${item.to}/`)
      );
    return (
      <NavLink
        key={to}
        className={({ isActive }) =>
          `docs-topbar-link-devdocs ${styles.navLink} ${
            variant === 'menu' ? styles.menuLink : ''
          } ${isActive || isKitchenParentActive ? 'is-active' : ''}`
        }
        end={end}
        to={to}
      >
        <Icon aria-hidden="true" size={variant === 'menu' ? 18 : 15} />
        <span>{t(labelKey)}</span>
        {count ? (
          <span aria-label={count.accessibleLabel} className="wm-badge">
            {count.count}
          </span>
        ) : null}
      </NavLink>
    );
  };

  const renderDesktopNavigationItem = (item: (typeof navigation)[number]) => {
    const childItems =
      item.to === '/recipes'
        ? recipesNavigation
        : item.to === '/meal-plan'
          ? mealPlanNavigation
          : item.to === '/kitchen'
            ? kitchenNavigation
            : null;
    if (!childItems) {
      return renderNavLink(item, 'bar');
    }
    const isOpen =
      item.to === '/recipes'
        ? isRecipesMenuOpen
        : item.to === '/meal-plan'
          ? isMealPlanMenuOpen
          : isKitchenMenuOpen;
    const submenuId =
      item.to === '/recipes'
        ? recipesMenuId
        : item.to === '/meal-plan'
          ? mealPlanMenuId
          : kitchenMenuId;

    return (
      <div
        className={styles.navGroup}
        key={item.to}
        onMouseEnter={() => setOpenDesktopMenu(item.to)}
        onMouseLeave={() => setOpenDesktopMenu(null)}
      >
        {renderNavLink(item, 'bar')}
        <button
          ref={
            item.to === '/recipes'
              ? recipesMenuToggleRef
              : item.to === '/meal-plan'
                ? mealPlanMenuToggleRef
                : kitchenMenuToggleRef
          }
          aria-controls={submenuId}
          aria-expanded={isOpen}
          aria-label={t('ui.navigation.toggleMenu', {
            section: t(item.labelKey),
          })}
          className={styles.navSubmenuToggle}
          type="button"
          onClick={() => setOpenDesktopMenu(isOpen ? null : item.to)}
        >
          <ChevronDown aria-hidden="true" size={14} />
        </button>
        {isOpen ? (
          <div
            aria-label={t('ui.navigation.sectionPages', {
              section: t(item.labelKey),
            })}
            className={styles.navDropdown}
            id={submenuId}
            role="group"
          >
            {childItems.map(({ to, labelKey, icon: Icon }) => {
              const count = navigationCounts.get(to);
              return (
                <NavLink
                  className={({ isActive }) =>
                    `${styles.navDropdownLink} ${isActive ? 'is-active' : ''}`
                  }
                  key={to}
                  to={to}
                >
                  <Icon aria-hidden="true" size={16} />
                  <span>{t(labelKey)}</span>
                  {count ? (
                    <span
                      aria-label={count.accessibleLabel}
                      className="wm-badge"
                    >
                      {count.count}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  };

  const renderMobileNavigationItem = (item: (typeof navigation)[number]) => (
    <div className={styles.menuGroup} key={item.to}>
      {renderNavLink(item, 'menu')}
      {(item.to === '/recipes'
        ? recipesNavigation
        : item.to === '/meal-plan'
          ? mealPlanNavigation
          : item.to === '/kitchen'
            ? kitchenNavigation
            : []
      ).map(({ to, labelKey, icon: Icon }) => {
        const count = navigationCounts.get(to);
        return (
          <NavLink
            className={({ isActive }) =>
              `${styles.navLink} ${styles.menuLink} ${styles.nestedMenuLink} ${
                isActive ? 'is-active' : ''
              }`
            }
            key={to}
            to={to}
          >
            <Icon aria-hidden="true" size={16} />
            <span>{t(labelKey)}</span>
            {count ? (
              <span aria-label={count.accessibleLabel} className="wm-badge">
                {count.count}
              </span>
            ) : null}
          </NavLink>
        );
      })}
    </div>
  );

  return (
    <div className={styles.shell}>
      <header ref={headerRef} className={`docs-topbar ${styles.header}`}>
        <div className={`docs-topbar-inner ${styles.headerInner}`}>
          <NavLink
            className={`docs-topbar-brand ${styles.brand}`}
            to="/"
            aria-label={t('ui.shell.home', { brand: t('ui.shell.brand') })}
          >
            {brandIconSrc ? (
              <img src={brandIconSrc} alt="" width={18} height={18} />
            ) : (
              <ChefHat aria-hidden="true" size={18} />
            )}
            <strong>{t('ui.shell.brand')}</strong>
          </NavLink>
          <nav
            className={`docs-topbar-nav ${styles.navigation}`}
            aria-label={t('ui.shell.primaryNavigation')}
          >
            {navigation
              .filter(({ to }) => to !== '/settings')
              .map(renderDesktopNavigationItem)}
          </nav>
          <div className={styles.headerActions}>
            <SearchTypeahead
              formLabel={t('ui.shell.globalSearch')}
              inputLabel={t('ui.shell.globalSearch')}
              items={searchItems}
              value={searchQuery}
              onSubmit={submitSearch}
              onValueChange={setSearchQuery}
            />
            <NavLink
              aria-label={t('ui.shell.settings')}
              className={({ isActive }) =>
                `docs-topbar-toggle ${styles.settingsButton} ${
                  isActive ? 'is-active' : ''
                }`
              }
              to="/settings"
            >
              <Settings aria-hidden="true" size={20} />
            </NavLink>
          </div>
          <Link
            aria-label={t('ui.shell.searchInventory')}
            className={`docs-topbar-toggle ${styles.mobileSearchButton}`}
            to="/search"
          >
            <Search aria-hidden="true" size={20} />
          </Link>
          <button
            ref={menuToggleRef}
            className={`docs-topbar-toggle ${styles.menuToggle}`}
            type="button"
            aria-expanded={isMenuOpen}
            aria-controls={menuId}
            aria-label={t('ui.shell.openMenu')}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? (
              <X aria-hidden="true" size={20} />
            ) : (
              <Menu aria-hidden="true" size={20} />
            )}
          </button>
        </div>
      </header>

      {/* Rendered outside <header> because the topbar's backdrop-filter makes it
          a containing block for fixed-position descendants. */}
      {isMenuOpen ? (
        <>
          {/* Pointer-only backdrop: keyboard users close the menu with Escape
              or the Close menu button. */}
          <div
            aria-hidden="true"
            className={styles.menuScrim}
            onClick={() => setIsMenuOpen(false)}
          />
          <nav
            id={menuId}
            className={`${styles.menuPanel} ${styles.menuPanelOpen}`}
            aria-label={t('ui.shell.menu')}
          >
            <button
              className={styles.menuClose}
              type="button"
              aria-label={t('ui.shell.closeMenu')}
              onClick={() => {
                setIsMenuOpen(false);
                menuToggleRef.current?.focus();
              }}
            >
              <X aria-hidden="true" size={20} />
            </button>
            {navigation.map(renderMobileNavigationItem)}
          </nav>
        </>
      ) : null}

      {notice}

      <main
        className={`${styles.main} ${
          isFullWidthPage ? styles.mainFullWidth : ''
        }`}
      >
        {children}
      </main>

      <footer ref={footerRef} className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerSummary}>
            {createElement('wm-app-switcher', { label: t('ui.shell.apps') })}
            <p>{t('ui.shell.footerSummary')}</p>
            <Link to="/download">{t('ui.shell.installApp')}</Link>
            {/* The repository is public, so the footer links to the
                accessibility statement on GitHub, as corpo's accessibility
                standard asks. It's written only in English. */}
            <a href={STATEMENT_URL} hrefLang="en">
              {t('ui.shell.accessibility')}
            </a>
          </div>
          <div className={styles.footerControls}>
            <div
              className={styles.flavorGroup}
              role="group"
              aria-label={t('ui.shell.themeFlavor')}
            >
              {themeFlavors.map(({ id, labelKey, swatchClass }) => (
                <button
                  key={id}
                  className={`docs-topbar-toggle ${styles.flavorButton} ${
                    flavor === id ? styles.flavorButtonActive : ''
                  }`}
                  type="button"
                  onClick={() => onFlavorChange(id)}
                  aria-label={t(labelKey)}
                  aria-pressed={flavor === id}
                >
                  <span
                    className={`${styles.flavorSwatch} ${swatchClass}`}
                    aria-hidden="true"
                  />
                  <span>{t(labelKey)}</span>
                  {flavor === id ? (
                    <Check
                      aria-hidden="true"
                      className={styles.flavorCheck}
                      size={14}
                      strokeWidth={3}
                    />
                  ) : null}
                </button>
              ))}
            </div>
            <button
              className="docs-topbar-toggle"
              type="button"
              onClick={onToggleTheme}
              aria-label={t('ui.shell.useTheme', {
                theme:
                  theme === 'light' ? t('ui.shell.dark') : t('ui.shell.light'),
              })}
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              <span>
                {theme === 'light' ? t('ui.shell.dark') : t('ui.shell.light')}
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Props for {@link PageHeader} other than its title. */
interface PageHeaderBaseProps {
  /**
   * A short label shown above the title, such as a room name. When omitted,
   * none is shown.
   */
  eyebrow?: ReactNode;
  /** Text shown under the title. When omitted, none is shown. */
  description?: ReactNode;
  /** Content shown beside the title, such as a button. */
  action?: ReactNode;
  /**
   * The navigation path whose icon is shown next to the title. When omitted,
   * no icon is shown.
   */
  navigationPath?: NavigationPath;
  /**
   * The section of the app the page's item belongs to, such as Recipes, named
   * after the item in the browser tab. Give it on a page that shows one item.
   * When omitted, the tab names only the page and the app.
   */
  documentSection?: string;
}

/**
 * Props for {@link PageHeader}. Text props accept elements so that user data,
 * such as a recipe name, can be wrapped in `dir="auto"` and `translate="no"`.
 * The browser tab needs plain text, so a title that's an element needs a
 * `documentTitle`.
 */
type PageHeaderProps = PageHeaderBaseProps &
  (
    | {
        /** The page title. */
        title: string;
        /**
         * The page's name in the browser tab. Defaults to the title.
         */
        documentTitle?: string;
      }
    | {
        /**
         * The page title. Wrap user data in
         * `<span dir="auto" translate="no">`, or pass a `<Trans>` element for
         * a title that mixes UI text and user data.
         */
        title: ReactElement;
        /** The page's name in the browser tab, in plain text. */
        documentTitle: string;
      }
  );

/** A page in a breadcrumb trail. */
interface BreadcrumbItem {
  /**
   * The text shown for the page. Wrap user data, such as a recipe name, in
   * `<span dir="auto" translate="no">`.
   */
  label: ReactNode;
  /** The page's app path. When omitted, the item is shown without a link. */
  to?: string;
}

/** Shows a breadcrumb trail with each item that has a path as a link. */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const { t } = useTranslation();
  return (
    <SharedBreadcrumbs
      label={t('ui.breadcrumbs.label')}
      className={styles.breadcrumbs}
      items={items.map((item, index) => ({
        id: `${item.to ?? ''}-${index}`,
        // ui-react types labels as strings but renders them as children.
        label: item.label as string,
        href: item.to || undefined,
      }))}
      renderLink={(item) => <Link to={item.href}>{item.label}</Link>}
    />
  );
}

/**
 * Shows a page title with optional eyebrow, description, icon and action, and
 * names the page in the browser tab, such as "Meal plan | Inventory".
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  navigationPath,
  documentTitle,
  documentSection,
}: PageHeaderProps) {
  const TitleIcon = findNavigationItem(navigationPath)?.icon;
  useDocumentTitle(
    documentTitle ?? (typeof title === 'string' ? title : undefined),
    documentSection
  );

  return (
    <SharedPageHeader
      // ui-react types these as strings but renders them as children.
      title={title as string}
      eyebrow={eyebrow as string | undefined}
      description={description}
      action={action}
      icon={TitleIcon ? <TitleIcon aria-hidden="true" size={24} /> : null}
      classNames={{
        root: styles.pageHeader,
        eyebrow: styles.eyebrow,
        title: styles.pageTitle,
        action: styles.pageHeaderAction,
      }}
    />
  );
}

/**
 * Shows the icon of a page in the navigation menus, including a menu's
 * sub-pages such as Leftovers, `size` pixels square. Defaults to 28 pixels.
 */
export function NavigationPageIcon({
  path,
  size = 28,
}: {
  path: NavigationPath;
  size?: number;
}) {
  const navigationItem = findNavigationItem(path);
  if (!navigationItem) {
    return null;
  }
  const Icon = navigationItem.icon;
  return <Icon aria-hidden="true" size={size} />;
}

/** Shows a status message while the inventory is loading. */
export function LoadingState() {
  const { t } = useTranslation();
  return (
    <Alert
      role="status"
      tone="neutral"
      className={`${styles.feedback} ${styles.centered}`}
    >
      <ChefHat className={styles.pulse} aria-hidden="true" size={32} />
      <p>{t('ui.loading.message')}</p>
    </Alert>
  );
}

/**
 * Shows an alert that the inventory couldn't be opened, with an error message
 * and advice to reload.
 */
export function ErrorState({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div className="wm-card">
      <Alert role="alert" tone="danger" className={styles.feedback}>
        <h2>{t('ui.error.title')}</h2>
        <p>{message}</p>
        <p>{t('ui.error.recovery')}</p>
      </Alert>
    </div>
  );
}

/** Props for {@link PreviewImage}. */
interface PreviewImageProps {
  /** The name of the pictured item, used in the image's alternative text. */
  name: string;
  /** The image URL, or `null` to show a placeholder. */
  imageUrl: string | null;
  /**
   * The size: `card` for list cards or `detail` for a larger image on a
   * detail page. Defaults to `card`.
   */
  variant?: 'card' | 'detail';
  /** Extra CSS classes for the image or placeholder. Defaults to none. */
  className?: string;
}

/** Shows an item's preview image, or a placeholder when it has none. */
export function PreviewImage({
  name,
  imageUrl,
  variant = 'card',
  className = '',
}: PreviewImageProps) {
  const { t } = useTranslation();
  const classes = `${styles.recipeImageBase} ${
    variant === 'detail' ? styles.recipeImageDetail : ''
  } ${className}`;

  return (
    <SharedPreviewImage
      alt={t('ui.previewImage.alt', { name })}
      className={classes}
      src={imageUrl}
      fallbackLabel={t('ui.previewImage.placeholder', { name })}
      fallbackClassName={`${classes} ${styles.recipeImagePlaceholder}`}
      fallback={
        <>
          <ChefHat aria-hidden="true" size={variant === 'detail' ? 48 : 32} />
          <span>{t('ui.previewImage.empty')}</span>
        </>
      }
    />
  );
}

/** Props for {@link RecipePreviewImage}. */
interface RecipePreviewImageProps {
  /** The recipe whose title and image to show. */
  recipe: { title: string; imageUrl: string | null };
  /** The size, as for {@link PreviewImage}. Defaults to `card`. */
  variant?: 'card' | 'detail';
  /** Extra CSS classes for the image or placeholder. Defaults to none. */
  className?: string;
}

/** Shows a recipe's preview image, or a placeholder when it has none. */
export function RecipePreviewImage({
  recipe,
  variant,
  className,
}: RecipePreviewImageProps) {
  return (
    <PreviewImage
      className={className}
      imageUrl={recipe.imageUrl}
      name={recipe.title}
      variant={variant}
    />
  );
}
