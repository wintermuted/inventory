import { MeasurementSystem, measurementUnits } from '@inventory/domain';
import { useFormatters } from '@inventory/i18n';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './feature-inventory.module.css';
import type { listMessages } from './locales/list.en';

export { measurementUnits };

/** A measurement system, or `count` for items counted in whole units. */
type QuantitySystem = MeasurementSystem | 'count';
const quantitySystems: QuantitySystem[] = ['metric', 'imperial', 'count'];
const countUnits = ['units'];
const remainingPercentageStops = [
  0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100,
] as const;

/** The catalog key under `inventory.units` of a built-in unit's label. */
type UnitKey = keyof typeof listMessages.units;

/** The catalog keys of the built-in quantity and capacity units, by unit code. */
const unitKeys = new Map<string, UnitKey>([
  ['g', 'gram'],
  ['kg', 'kilogram'],
  ['mL', 'milliliter'],
  ['L', 'liter'],
  ['oz', 'ounce'],
  ['lb', 'pound'],
  ['fl oz', 'fluidOunce'],
  ['cup', 'cup'],
  ['units', 'count'],
]);

/**
 * Returns the label of a quantity or capacity unit in the active language.
 *
 * @param unit - The stored unit code, such as `g`, `fl oz` or `units`.
 * @param t - The translate function from `useTranslation()`, without a key
 * prefix.
 * @returns The translated label of a built-in unit, or `unit` unchanged when
 * it isn't one.
 */
export function unitLabel(unit: string, t: TFunction): string {
  const key = unitKeys.get(unit);
  return key ? t(`inventory.units.${key}`) : unit;
}

/** Props for {@link QuantityFields}. */
interface QuantityFieldsProps {
  /** A prefix for the ids of the inputs, unique on the page. */
  idPrefix: string;
  /** The measurement system whose units the unit picker offers. */
  measurementSystem: MeasurementSystem;
  /** The selected unit. `units` selects the count quantity type. */
  quantityUnit: string;
  /** The total quantity, as typed into the input. */
  quantity: string;
  /** The quantity left, in `quantityUnit`, as text. */
  remainingQuantity: string;
  /** Called when the user picks the metric or imperial quantity type. */
  onMeasurementSystemChange: (system: MeasurementSystem) => void;
  /**
   * Called when the user picks a unit, or with `units` when they pick the count
   * quantity type.
   */
  onQuantityUnitChange: (unit: string) => void;
  /** Called when the user edits the total quantity, with the raw input text. */
  onQuantityChange: (quantity: string) => void;
  /**
   * Called with a new remaining quantity when the user edits it, or when it is
   * recalculated from the remaining percentage. Called with an empty string
   * when it can't be calculated.
   */
  onRemainingQuantityChange: (quantity: string) => void;
}

/**
 * How the user enters the remaining quantity.
 *
 * - `amount`: as a number in the quantity unit.
 * - `percentage`: as a percentage of the total, in steps of 12.5%.
 */
type RemainingQuantityMode = 'amount' | 'percentage';
const remainingPercentageStep = 12.5;

/** Formats a calculated quantity rounded to at most six decimal places. */
function formatCalculatedQuantity(value: number): string {
  return String(Number(value.toFixed(6)));
}

/**
 * Returns the quantity that a percentage of a total represents.
 *
 * @param quantity - The total quantity, as text.
 * @param percentage - The percentage remaining, from `0` to `100`, as text.
 * @returns The remaining quantity as text, or an empty string when either
 * input is blank or not a number.
 */
function calculateRemainingQuantity(
  quantity: string,
  percentage: string
): string {
  if (!quantity.trim() || !percentage.trim()) {
    return '';
  }

  const numericQuantity = Number(quantity);
  const numericPercentage = Number(percentage);
  if (
    !Number.isFinite(numericQuantity) ||
    !Number.isFinite(numericPercentage)
  ) {
    return '';
  }

  return formatCalculatedQuantity(numericQuantity * (numericPercentage / 100));
}

/**
 * Returns the share of a total that a remaining quantity represents, rounded to
 * the nearest 12.5% step and limited to `0`–`100`.
 *
 * @param quantity - The total quantity, as text.
 * @param remainingQuantity - The quantity left, as text.
 * @returns The percentage as text, or `0` when either input is not a number
 * or the total is not positive.
 */
function calculateRemainingPercentage(
  quantity: string,
  remainingQuantity: string
): string {
  const numericQuantity = Number(quantity);
  const numericRemainingQuantity = Number(remainingQuantity);
  if (
    !Number.isFinite(numericQuantity) ||
    !Number.isFinite(numericRemainingQuantity) ||
    numericQuantity <= 0
  ) {
    return '0';
  }

  const percentage = (numericRemainingQuantity / numericQuantity) * 100;
  return formatCalculatedQuantity(
    Math.min(
      100,
      Math.max(
        0,
        Math.round(percentage / remainingPercentageStep) *
          remainingPercentageStep
      )
    )
  );
}

/**
 * Lets the user enter a quantity: its type (metric, imperial or count), unit,
 * total and remaining amount, either as an amount or as a percentage slider.
 */
export function QuantityFields({
  idPrefix,
  measurementSystem,
  quantityUnit,
  quantity,
  remainingQuantity,
  onMeasurementSystemChange,
  onQuantityUnitChange,
  onQuantityChange,
  onRemainingQuantityChange,
}: QuantityFieldsProps) {
  const { t } = useTranslation();
  const { formatNumber } = useFormatters();
  const [remainingQuantityMode, setRemainingQuantityMode] =
    useState<RemainingQuantityMode>('amount');
  const [remainingPercentage, setRemainingPercentage] = useState('0');

  useEffect(() => {
    if (remainingQuantityMode === 'percentage') {
      const percentage = calculateRemainingPercentage(
        quantity,
        remainingQuantity
      );
      const estimatedQuantity = calculateRemainingQuantity(
        quantity,
        percentage
      );
      setRemainingPercentage(percentage);
      if (estimatedQuantity !== remainingQuantity) {
        onRemainingQuantityChange(estimatedQuantity);
      }
    }
  }, [
    onRemainingQuantityChange,
    quantity,
    remainingQuantity,
    remainingQuantityMode,
  ]);

  const estimatedRemainingQuantity = calculateRemainingQuantity(
    quantity,
    remainingPercentage
  );
  const quantitySystem: QuantitySystem =
    quantityUnit === countUnits[0] ? 'count' : measurementSystem;
  const quantityUnitOptions = measurementUnits[measurementSystem];

  function formatPercentage(percentage: number): string {
    return formatNumber(percentage / 100, {
      style: 'percent',
      maximumFractionDigits: 1,
    });
  }

  function changeQuantitySystem(system: QuantitySystem) {
    if (system === 'count') {
      onQuantityUnitChange(countUnits[0]);
      return;
    }

    onMeasurementSystemChange(system);
  }

  function changeRemainingQuantityMode(mode: RemainingQuantityMode) {
    setRemainingQuantityMode(mode);
    if (mode === 'percentage') {
      const percentage = calculateRemainingPercentage(
        quantity,
        remainingQuantity
      );
      setRemainingPercentage(percentage);
      onRemainingQuantityChange(
        calculateRemainingQuantity(quantity, percentage)
      );
    }
  }

  function changeQuantity(value: string) {
    onQuantityChange(value);
    if (remainingQuantityMode === 'percentage') {
      onRemainingQuantityChange(
        calculateRemainingQuantity(value, remainingPercentage)
      );
    }
  }

  function changeRemainingPercentage(value: string) {
    setRemainingPercentage(value);
    onRemainingQuantityChange(calculateRemainingQuantity(quantity, value));
  }

  return (
    <div className={styles.quantityFields}>
      <fieldset className={styles.unitSystem}>
        <legend>{t('inventory.quantity.type')}</legend>
        <div className={styles.unitSystemOptions}>
          {quantitySystems.map((system) => (
            <label className={styles.unitSystemOption} key={system}>
              <input
                checked={quantitySystem === system}
                name={`${idPrefix}-system`}
                type="radio"
                value={system}
                onChange={() => changeQuantitySystem(system)}
              />
              <span>{t(`inventory.quantity.${system}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {quantitySystem === 'count' ? null : (
        <label htmlFor={`${idPrefix}-unit`}>
          {t('inventory.quantity.unit')}
          <select
            id={`${idPrefix}-unit`}
            value={quantityUnit}
            onChange={(event) =>
              onQuantityUnitChange(event.currentTarget.value)
            }
          >
            {quantityUnitOptions.map((unit) => (
              <option key={unit} value={unit}>
                {unitLabel(unit, t)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label htmlFor={`${idPrefix}-total`}>
        {t('inventory.quantity.total')}
        <input
          id={`${idPrefix}-total`}
          min="0"
          required
          step="any"
          type="number"
          value={quantity}
          onChange={(event) => changeQuantity(event.currentTarget.value)}
        />
      </label>
      <fieldset className={styles.unitSystem}>
        <legend>{t('inventory.quantity.remainingMode')}</legend>
        <div className={styles.unitSystemOptions}>
          {(['amount', 'percentage'] as const).map((mode) => (
            <label className={styles.unitSystemOption} key={mode}>
              <input
                checked={remainingQuantityMode === mode}
                name={`${idPrefix}-remaining-mode`}
                type="radio"
                value={mode}
                onChange={() => changeRemainingQuantityMode(mode)}
              />
              <span>{t(`inventory.quantity.${mode}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {remainingQuantityMode === 'amount' ? (
        <label htmlFor={`${idPrefix}-remaining`}>
          {t('inventory.quantity.remaining')}
          <input
            id={`${idPrefix}-remaining`}
            min="0"
            required
            step="any"
            type="number"
            value={remainingQuantity}
            onChange={(event) =>
              onRemainingQuantityChange(event.currentTarget.value)
            }
          />
        </label>
      ) : (
        <div className={styles.percentageField}>
          <label htmlFor={`${idPrefix}-remaining-percentage`}>
            {t('inventory.quantity.percentageRemaining')}
          </label>
          <input
            aria-describedby={`${idPrefix}-remaining-estimate`}
            className={styles.percentageSlider}
            id={`${idPrefix}-remaining-percentage`}
            list={`${idPrefix}-remaining-stops`}
            max="100"
            min="0"
            step={remainingPercentageStep}
            type="range"
            value={remainingPercentage}
            onChange={(event) =>
              changeRemainingPercentage(event.currentTarget.value)
            }
          />
          <datalist id={`${idPrefix}-remaining-stops`}>
            {remainingPercentageStops.map((stop) => (
              <option key={stop} value={stop}>
                {formatPercentage(stop)}
              </option>
            ))}
          </datalist>
          <div className={styles.percentageSummary}>
            <output
              className={styles.percentageValue}
              htmlFor={`${idPrefix}-remaining-percentage`}
            >
              {formatPercentage(Number(remainingPercentage))}
            </output>
            <span
              aria-live="polite"
              className={styles.quantityEstimate}
              id={`${idPrefix}-remaining-estimate`}
            >
              {t('inventory.quantity.estimated', {
                quantity: estimatedRemainingQuantity,
                unit: unitLabel(quantityUnit, t),
              })}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
