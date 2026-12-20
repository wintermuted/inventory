import { MeasurementSystem, measurementUnits } from '@inventory/domain';
import { useEffect, useState } from 'react';
import styles from './feature-inventory.module.css';

export { measurementUnits };

/** A measurement system, or `count` for items counted in whole units. */
type QuantitySystem = MeasurementSystem | 'count';
const quantitySystems: QuantitySystem[] = ['metric', 'imperial', 'count'];
const countUnits = ['units'];
const remainingPercentageStops = [
  0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100,
] as const;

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

  return formatCalculatedQuantity(
    numericQuantity * (numericPercentage / 100)
  );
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
        <legend>Quantity type</legend>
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
              <span>
                {system === 'metric'
                  ? 'Metric'
                  : system === 'imperial'
                    ? 'Imperial'
                    : 'Count'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {quantitySystem === 'count' ? null : (
        <label htmlFor={`${idPrefix}-unit`}>
          Unit
          <select
            id={`${idPrefix}-unit`}
            value={quantityUnit}
            onChange={(event) => onQuantityUnitChange(event.currentTarget.value)}
          >
            {quantityUnitOptions.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>
        </label>
      )}
      <label htmlFor={`${idPrefix}-total`}>
        Total quantity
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
        <legend>Enter remaining as</legend>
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
              <span>{mode === 'amount' ? 'Amount' : 'Percentage'}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {remainingQuantityMode === 'amount' ? (
        <label htmlFor={`${idPrefix}-remaining`}>
          Quantity remaining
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
            Percentage remaining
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
                {stop}%
              </option>
            ))}
          </datalist>
          <div className={styles.percentageSummary}>
            <output
              className={styles.percentageValue}
              htmlFor={`${idPrefix}-remaining-percentage`}
            >
              {remainingPercentage}%
            </output>
            <span
              aria-live="polite"
              className={styles.quantityEstimate}
              id={`${idPrefix}-remaining-estimate`}
            >
              Estimated: {estimatedRemainingQuantity} {quantityUnit}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
