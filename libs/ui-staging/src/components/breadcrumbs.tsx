import type { ReactNode } from 'react';

export interface BreadcrumbItem {
  id: string;
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[];
  label: string;
  className?: string;
  renderLink?: (item: BreadcrumbItem & { href: string }) => ReactNode;
}

export function Breadcrumbs({
  items,
  label,
  className,
  renderLink,
}: BreadcrumbsProps) {
  return (
    <nav aria-label={label} className={className}>
      <ol>
        {items.map((item) => (
          <li key={item.id}>
            {item.href !== undefined ? (
              renderLink ? (
                renderLink({ ...item, href: item.href })
              ) : (
                <a href={item.href}>{item.label}</a>
              )
            ) : (
              <span>{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
