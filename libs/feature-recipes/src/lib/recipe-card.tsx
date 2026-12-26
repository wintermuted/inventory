import { recipeTotalTimeMinutes, type Recipe } from '@inventory/domain';
import {
  RecipePreviewImage,
  usePresetText,
  userTextProps,
} from '@inventory/ui';
import type { ReactNode } from 'react';
import { Trans } from 'react-i18next';
import { Link } from 'react-router-dom';
import styles from './feature-recipes.module.css';

/** Props for {@link RecipeCard}. */
export interface RecipeCardProps {
  /** The recipe to show. */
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
  /**
   * The card layout. Defaults to `'catalog'`.
   *
   * - `catalog`: the image, then the linked title, full timing metadata and
   *   children grouped together.
   * - `discovery`: the whole image and title area is one link, with total
   *   time only.
   * - `book`: image, title, metadata and children stacked.
   */
  variant?: 'catalog' | 'discovery' | 'book';
  /** The link target. Defaults to the recipe's detail page. */
  to?: string;
  /** The heading level for the recipe title. Defaults to `3`. */
  headingLevel?: 2 | 3;
  /** An extra class name added to the card. */
  className?: string;
  /** Content appended to the end of the metadata line. */
  metadataSuffix?: ReactNode;
  /** Content shown after the metadata. */
  children?: ReactNode;
  /** Content shown at the end of the card, outside the recipe link. */
  actions?: ReactNode;
}

/** Shows a recipe's image, title, category and timing as a linked card. */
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
  const presetText = usePresetText();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const image = (
    <RecipePreviewImage
      className={
        variant === 'discovery' ? styles.discoveryImage : styles.cookbookImage
      }
      recipe={recipe}
    />
  );
  const category = <span {...userTextProps(recipe.category)} />;
  const metadata = (
    <p>
      {variant === 'discovery' ? (
        <Trans
          i18nKey="recipes.card.discoveryMetadata"
          values={{
            category: presetText(recipe.category),
            minutes: recipeTotalTimeMinutes(recipe),
          }}
          components={{ category }}
        />
      ) : (
        <Trans
          i18nKey="recipes.card.metadata"
          values={{
            category: presetText(recipe.category),
            servings: recipe.servings,
            prep: recipe.prepTimeMinutes,
            cook: recipe.cookTimeMinutes,
            total: recipeTotalTimeMinutes(recipe),
          }}
          components={{ category }}
        />
      )}
      {metadataSuffix}
    </p>
  );
  const heading = (
    <Heading dir="auto" translate="no">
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
              <Heading dir="auto" translate="no">
                {recipe.title}
              </Heading>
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
