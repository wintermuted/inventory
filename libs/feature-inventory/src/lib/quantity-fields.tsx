import { MeasurementSystem } from '@inventory/domain';
import styles from './feature-inventory.module.css';

export const measurementUnits: Record<MeasurementSystem, string[]> = {
  metric: ['g', 'kg', 'mL', 'L'],
  imperial: ['oz', 'lb', 'fl oz', 'cup'],
};

interface QuantityFieldsProps {
  idPrefix: string;
  measurementSystem: MeasurementSystem;
  quantityUnit: string;
  quantity: string;
  remainingQuantity: string;
  onMeasurementSystemChange: (system: MeasurementSystem) => void;
  onQuantityUnitChange: (unit: string) => void;
  onQuantityChange: (quantity: string) => void;
  onRemainingQuantityChange: (quantity: string) => void;
}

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
  return (
    <div className={styles.quantityFields}>
      <fieldset className={styles.unitSystem}>
        <legend>Unit system</legend>
        <div className={styles.unitSystemOptions}>
          {(['metric', 'imperial'] as const).map((system) => (
            <label className={styles.unitSystemOption} key={system}>
              <input
                checked={measurementSystem === system}
                name={`${idPrefix}-system`}
                type="radio"
                value={system}
                onChange={() => onMeasurementSystemChange(system)}
              />
              <span>
                {system === 'metric' ? 'Metric' : 'Imperial'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${idPrefix}-unit`}>
        Unit
        <select
          id={`${idPrefix}-unit`}
          value={quantityUnit}
          onChange={(event) => onQuantityUnitChange(event.currentTarget.value)}
        >
          {measurementUnits[measurementSystem].map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${idPrefix}-total`}>
        Total quantity
        <input
          id={`${idPrefix}-total`}
          min="0"
          required
          step="any"
          type="number"
          value={quantity}
          onChange={(event) => onQuantityChange(event.currentTarget.value)}
        />
      </label>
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
    </div>
  );
}
