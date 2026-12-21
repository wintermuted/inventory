import {
  Alert,
  Breadcrumbs as SharedBreadcrumbs,
  PageHeader as SharedPageHeader,
  PreviewImage as SharedPreviewImage,
} from '@wintermuted/ui-react';
import {
  BookOpen,
  CalendarDays,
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
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { SearchItem, SearchTypeahead } from './search';
import styles from './ui.module.css';

const navigation = [
  { to: '/', label: 'Home', icon: ChefHat, end: true },
  { to: '/discovery', label: 'Discovery', icon: PackageSearch, end: true },
  { to: '/recipes', label: 'Recipes', icon: BookOpen, end: false },
  { to: '/meal-plan', label: 'Meal plan', icon: CalendarDays, end: false },
  { to: '/kitchen', label: 'My Kitchen', icon: House, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

const mealPlanNavigation = [
  {
    to: '/meal-plan/shopping-list',
    label: 'Shopping list',
    icon: ShoppingCart,
    end: true,
  },
] as const;

const recipesNavigation = [
  { to: '/recipes/my-recipes', label: 'My Recipes', icon: ChefHat, end: true },
  { to: '/recipes/cookbooks', label: 'Cookbooks', icon: BookOpen, end: true },
  { to: '/cooking-actions', label: 'Cooking wiki', icon: BookOpen, end: true },
] as const;

const kitchenNavigation = [
  { to: '/leftovers', label: 'Leftovers', icon: Snowflake, end: false },
  { to: '/ingredients', label: 'Ingredients', icon: CookingPot, end: false },
  { to: '/tools', label: 'Tools', icon: Utensils, end: false },
  {
    to: '/cooking-tools',
    label: 'Cooking tools wiki',
    icon: BookOpen,
    end: true,
  },
  { to: '/locations', label: 'Locations', icon: MapPin, end: false },
] as const;

/** An entry in any of the app's navigation menus. */
type NavigationItem =
  | (typeof navigation)[number]
  | (typeof recipesNavigation)[number]
  | (typeof mealPlanNavigation)[number]
  | (typeof kitchenNavigation)[number];

/** The path of a page that appears in the app's navigation menus. */
export type NavigationPath = NavigationItem['to'];

/** The accent color palettes the user can choose for the app theme. */
export type ThemeFlavor = 'neutral' | 'herb' | 'citrus' | 'tomato' | 'oat';

const themeFlavors: {
  id: ThemeFlavor;
  label: string;
  swatchClass: string;
}[] = [
  { id: 'neutral', label: 'Neutral', swatchClass: styles.flavorNeutral },
  { id: 'herb', label: 'Herb', swatchClass: styles.flavorHerb },
  { id: 'citrus', label: 'Citrus', swatchClass: styles.flavorCitrus },
  { id: 'tomato', label: 'Tomato', swatchClass: styles.flavorTomato },
  { id: 'oat', label: 'Oat', swatchClass: styles.flavorOat },
];

/** Props for {@link AppShell}. */
interface AppShellProps extends PropsWithChildren {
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
  /** Called when the user switches between the light and dark themes. */
  onToggleTheme: () => void;
  /** Called when the user picks a theme flavor, with that flavor. */
  onFlavorChange: (flavor: ThemeFlavor) => void;
}

/**
 * Shows the app frame around the current page: the header with navigation
 * menus and global search, the mobile menu, and the footer with theme
 * controls. `children` is shown in the main content area.
 *
 * Scrolls to the top on forward navigation, closes open menus when the route
 * changes, and opens the search page when the user submits a search.
 */
export function AppShell({
  children,
  theme,
  flavor,
  leftoverCount,
  readyRecipeCount,
  searchItems = [],
  onToggleTheme,
  onFlavorChange,
}: AppShellProps) {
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
        count: leftoverCount,
        accessibleLabel: `${leftoverCount} ${
          leftoverCount === 1 ? 'leftover' : 'leftovers'
        }`,
      },
    ],
    [
      '/recipes',
      {
        count: readyRecipeCount,
        accessibleLabel: `${readyRecipeCount} ready ${
          readyRecipeCount === 1 ? 'recipe' : 'recipes'
        }`,
      },
    ],
  ]);

  const setOpenDesktopMenu = (path: NavigationPath | null) => {
    setIsRecipesMenuOpen(path === '/recipes');
    setIsMealPlanMenuOpen(path === '/meal-plan');
    setIsKitchenMenuOpen(path === '/kitchen');
  };

  const renderNavLink = (
    { to, label, icon: Icon, end }: NavigationItem,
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
        <span>{label}</span>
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
          aria-label={`Toggle ${item.label} menu`}
          className={styles.navSubmenuToggle}
          type="button"
          onClick={() => setOpenDesktopMenu(isOpen ? null : item.to)}
        >
          <ChevronDown aria-hidden="true" size={14} />
        </button>
        {isOpen ? (
          <div
            aria-label={`${item.label} pages`}
            className={styles.navDropdown}
            id={submenuId}
            role="group"
          >
            {childItems.map(({ to, label, icon: Icon }) => {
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
                  <span>{label}</span>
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
      ).map(({ to, label, icon: Icon }) => {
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
            <span>{label}</span>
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
      <header className={`docs-topbar ${styles.header}`}>
        <div className={`docs-topbar-inner ${styles.headerInner}`}>
          <NavLink
            className={`docs-topbar-brand ${styles.brand}`}
            to="/"
            aria-label="Inventory home"
          >
            <ChefHat aria-hidden="true" size={18} />
            <strong>Inventory</strong>
          </NavLink>
          <nav
            className={`docs-topbar-nav wm-app-nav-nowrap ${styles.navigation}`}
            aria-label="Primary navigation"
          >
            {navigation
              .filter(({ to }) => to !== '/settings')
              .map(renderDesktopNavigationItem)}
          </nav>
          <SearchTypeahead
            formLabel="Global search"
            inputLabel="Global search"
            items={searchItems}
            value={searchQuery}
            onSubmit={submitSearch}
            onValueChange={setSearchQuery}
          />
          <NavLink
            aria-label="Settings"
            className={({ isActive }) =>
              `docs-topbar-toggle ${styles.settingsButton} ${
                isActive ? 'is-active' : ''
              }`
            }
            to="/settings"
          >
            <Settings aria-hidden="true" size={20} />
          </NavLink>
          <Link
            aria-label="Search inventory"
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
            aria-label="Open menu"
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
            aria-label="Menu"
          >
            <button
              className={styles.menuClose}
              type="button"
              aria-label="Close menu"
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

      <main
        className={`${styles.main} ${
          isFullWidthPage ? styles.mainFullWidth : ''
        }`}
      >
        {children}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerSummary}>
            <p>
              Cook with what you have. Your inventory stays in this browser.
            </p>
            <Link to="/download">Install app</Link>
          </div>
          <div className={styles.footerControls}>
            <div
              className={styles.flavorGroup}
              role="group"
              aria-label="Theme flavor"
            >
              {themeFlavors.map(({ id, label, swatchClass }) => (
                <button
                  key={id}
                  className={`docs-topbar-toggle ${styles.flavorButton} ${
                    flavor === id ? styles.flavorButtonActive : ''
                  }`}
                  type="button"
                  onClick={() => onFlavorChange(id)}
                  aria-label={label}
                  aria-pressed={flavor === id}
                >
                  <span
                    className={`${styles.flavorSwatch} ${swatchClass}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <button
              className="docs-topbar-toggle"
              type="button"
              onClick={onToggleTheme}
              aria-label={`Use ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Props for {@link PageHeader}. */
interface PageHeaderProps {
  /** A short label shown above the title. When omitted, none is shown. */
  eyebrow?: string;
  /** The page title. */
  title: string;
  /** Text shown under the title. When omitted, none is shown. */
  description?: string;
  /** Content shown beside the title, such as a button. */
  action?: ReactNode;
  /**
   * The navigation path whose icon is shown next to the title. When omitted,
   * no icon is shown.
   */
  navigationPath?: NavigationPath;
}

/** A page in a breadcrumb trail. */
interface BreadcrumbItem {
  /** The text shown for the page. */
  label: string;
  /** The page's app path. When omitted, the item is shown without a link. */
  to?: string;
}

/** Shows a breadcrumb trail with each item that has a path as a link. */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <SharedBreadcrumbs
      label="Breadcrumb"
      className={styles.breadcrumbs}
      items={items.map((item, index) => ({
        id: `${item.label}-${index}`,
        label: item.label,
        href: item.to || undefined,
      }))}
      renderLink={(item) => <Link to={item.href}>{item.label}</Link>}
    />
  );
}

/** Shows a page title with optional eyebrow, description, icon and action. */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  navigationPath,
}: PageHeaderProps) {
  const navigationItem = [
    ...navigation,
    ...recipesNavigation,
    ...mealPlanNavigation,
    ...kitchenNavigation,
  ].find((item) => item.to === navigationPath);
  const TitleIcon = navigationItem?.icon;

  return (
    <SharedPageHeader
      title={title}
      eyebrow={eyebrow}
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
 * Shows the icon of a top-level navigation page, `size` pixels square
 * (default `28`). Renders nothing for paths that aren't top-level.
 */
export function NavigationPageIcon({
  path,
  size = 28,
}: {
  path: NavigationPath;
  size?: number;
}) {
  const navigationItem = navigation.find((item) => item.to === path);
  if (!navigationItem) {
    return null;
  }
  const Icon = navigationItem.icon;
  return <Icon aria-hidden="true" size={size} />;
}

/** Shows a status message while the inventory is loading. */
export function LoadingState() {
  return (
    <Alert
      role="status"
      tone="neutral"
      className={`${styles.feedback} ${styles.centered}`}
    >
      <ChefHat className={styles.pulse} aria-hidden="true" size={32} />
      <p>Opening your kitchen inventory...</p>
    </Alert>
  );
}

/**
 * Shows an alert that the inventory couldn't be opened, with an error message
 * and advice to reload.
 */
export function ErrorState({ message }: { message: string }) {
  return (
    <div className="wm-card">
      <Alert role="alert" tone="danger" className={styles.feedback}>
        <h2>Inventory unavailable</h2>
        <p>{message}</p>
        <p>Your data has not been replaced. Reload to try opening it again.</p>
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
  const classes = `${styles.recipeImageBase} ${
    variant === 'detail' ? styles.recipeImageDetail : ''
  } ${className}`;

  return (
    <SharedPreviewImage
      alt={`${name} preview`}
      className={classes}
      src={imageUrl}
      fallbackLabel={`${name} image placeholder`}
      fallbackClassName={`${classes} ${styles.recipeImagePlaceholder}`}
      fallback={
        <>
          <ChefHat aria-hidden="true" size={variant === 'detail' ? 48 : 32} />
          <span>No preview image</span>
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
