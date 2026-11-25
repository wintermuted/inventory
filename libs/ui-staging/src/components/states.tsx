import type { ReactNode } from 'react';

export interface LoadingStateProps {
  message: string;
  icon?: ReactNode;
  className?: string;
}

export function LoadingState({ message, icon, className }: LoadingStateProps) {
  return (
    <div className={className} role="status">
      {icon}
      <p>{message}</p>
    </div>
  );
}

export interface ErrorStateProps {
  title: string;
  message: string;
  recovery?: ReactNode;
  className?: string;
}

export function ErrorState({
  title,
  message,
  recovery,
  className,
}: ErrorStateProps) {
  return (
    <div className={className} role="alert">
      <h2>{title}</h2>
      <p>{message}</p>
      {recovery}
    </div>
  );
}
