import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  classNames?: {
    root?: string;
    eyebrow?: string;
    title?: string;
    action?: string;
  };
}

export function PageHeader({
  title,
  eyebrow,
  description,
  icon,
  action,
  classNames = {},
}: PageHeaderProps) {
  return (
    <header className={classNames.root}>
      <div>
        {eyebrow ? <p className={classNames.eyebrow}>{eyebrow}</p> : null}
        <div className={classNames.title}>
          {icon}
          <h1>{title}</h1>
        </div>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className={classNames.action}>{action}</div> : null}
    </header>
  );
}
