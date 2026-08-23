import {
  BookOpen,
  CalendarDays,
  ChefHat,
  CookingPot,
  Moon,
  MapPin,
  PackageSearch,
  Settings,
  Snowflake,
  Sun,
  Utensils,
} from 'lucide-react';
import { PropsWithChildren, ReactNode, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import styles from './ui.module.css';

const navigation = [
  { to: '/', label: 'Discover', icon: PackageSearch, end: true },
  { to: '/ingredients', label: 'Ingredients', icon: CookingPot },
  { to: '/tools', label: 'Tools', icon: Utensils },
  { to: '/locations', label: 'Locations', icon: MapPin },
  { to: '/leftovers', label: 'Leftovers', icon: Snowflake },
  { to: '/recipes', label: 'Recipes', icon: BookOpen },
  { to: '/meal-plan', label: 'Meal plan', icon: CalendarDays },
  { to: '/settings', label: 'Settings', icon: Settings },
];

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

interface AppShellProps extends PropsWithChildren {
  theme: 'light' | 'dark';
  flavor: ThemeFlavor;
  onToggleTheme: () => void;
  onFlavorChange: (flavor: ThemeFlavor) => void;
}

export function AppShell({
  children,
  theme,
  flavor,
  onToggleTheme,
  onFlavorChange,
}: AppShellProps) {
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
            {navigation.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                className={({ isActive }) =>
                  `docs-topbar-link-devdocs ${styles.navLink} ${
                    isActive ? 'is-active' : ''
                  }`
                }
                end={end}
                to={to}
              >
                <Icon aria-hidden="true" size={15} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className={styles.main}>{children}</main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <p>Cook with what you have. Your inventory stays in this browser.</p>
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

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}

interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
      <ol>
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`}>
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: PageHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      <div>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action ? <div>{action}</div> : null}
    </header>
  );
}

export function LoadingState() {
  return (
    <div className={styles.centered} role="status">
      <ChefHat className={styles.pulse} aria-hidden="true" size={32} />
      <p>Opening your kitchen inventory...</p>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="wm-card" role="alert">
      <h2>Inventory unavailable</h2>
      <p>{message}</p>
      <p>Your data has not been replaced. Reload to try opening it again.</p>
    </div>
  );
}

interface PreviewImageProps {
  name: string;
  imageUrl: string | null;
  variant?: 'card' | 'detail';
  className?: string;
}

export function PreviewImage({
  name,
  imageUrl,
  variant = 'card',
  className = '',
}: PreviewImageProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  const classes = `${styles.recipeImageBase} ${
    variant === 'detail' ? styles.recipeImageDetail : ''
  } ${className}`;

  if (!imageUrl || failed) {
    return (
      <div
        aria-label={`${name} image placeholder`}
        className={`${classes} ${styles.recipeImagePlaceholder}`}
        role="img"
      >
        <ChefHat aria-hidden="true" size={variant === 'detail' ? 48 : 32} />
        <span>No preview image</span>
      </div>
    );
  }

  return (
    <img
      alt={`${name} preview`}
      className={classes}
      loading="lazy"
      src={imageUrl}
      onError={() => setFailed(true)}
    />
  );
}

interface RecipePreviewImageProps {
  recipe: { title: string; imageUrl: string | null };
  variant?: 'card' | 'detail';
  className?: string;
}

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
