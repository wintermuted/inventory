import { recipeTotalTimeMinutes, type Recipe } from '@inventory/domain';
import { RecipePreviewImage } from '@inventory/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styles from './feature-recipes.module.css';

export interface RecipeCardProps {
  recipe: Pick<
    Recipe,
    | 'id'
    | 'title'
    | 'imageUrl'
    | 'category'
    | 'servings'
    | 'prepTimeMinutes'
    | 'cookTimeMinutes'
  >;
  variant?: 'catalog' | 'discovery' | 'book';
  to?: string;
  headingLevel?: 2 | 3;
  className?: string;
  metadataSuffix?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

export function RecipeCard({
  recipe,
  variant = 'catalog',
  to = `/recipes/${encodeURIComponent(recipe.id)}`,
  headingLevel = 3,
  className,
  metadataSuffix,
  children,
  actions,
}: RecipeCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const image = (
    <RecipePreviewImage
      className={
        variant === 'discovery' ? styles.discoveryImage : styles.cookbookImage
      }
      recipe={recipe}
    />
  );
  const metadata = (
    <p>
      {recipe.category}
      {variant === 'discovery' ? (
        <> · {recipeTotalTimeMinutes(recipe)} min</>
      ) : (
        <>
          {' · '}Serves {recipe.servings} · {recipe.prepTimeMinutes} min prep
          {' · '}
          {recipe.cookTimeMinutes} min cook
          {' · '}
          {recipeTotalTimeMinutes(recipe)} min total
        </>
      )}
      {metadataSuffix}
    </p>
  );
  const heading = (
    <Heading>
      <Link to={to}>{recipe.title}</Link>
    </Heading>
  );

  return (
    <article
      className={[
        variant === 'discovery' ? styles.discoveryCard : undefined,
        className,
        'wm-card',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {variant === 'discovery' ? (
        <>
          <Link className={styles.discoveryCardLink} to={to}>
            {image}
            <div>
              <Heading>{recipe.title}</Heading>
              {metadata}
            </div>
          </Link>
          {children}
        </>
      ) : variant === 'catalog' ? (
        <>
          {image}
          <div>
            {heading}
            {metadata}
            {children}
          </div>
        </>
      ) : (
        <>
          {image}
          {heading}
          {metadata}
          {children}
        </>
      )}
      {actions}
    </article>
  );
}
