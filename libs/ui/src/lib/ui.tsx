import {
  BookOpen,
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
  { to: '/settings', label: 'Settings', icon: Settings },
];

interface AppShellProps extends PropsWithChildren {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function AppShell({ children, theme, onToggleTheme }: AppShellProps) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <NavLink className={styles.brand} to="/" aria-label="Inventory home">
          <span className={styles.brandMark}>
            <ChefHat aria-hidden="true" size={22} />
          </span>
          <span>
            <strong>Inventory</strong>
            <small>cook with what you have</small>
          </span>
        </NavLink>
        <button
          className="wm-button wm-button--ghost"
          type="button"
          onClick={onToggleTheme}
          aria-label={`Use ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          <span className={styles.themeLabel}>
            {theme === 'light' ? 'Dark' : 'Light'}
          </span>
        </button>
      </header>

      <aside className={styles.sidebar} aria-label="Primary navigation">
        <nav>
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.active : ''}`
              }
              end={end}
              to={to}
            >
              <Icon aria-hidden="true" size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className={styles.main}>{children}</main>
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
