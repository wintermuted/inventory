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
    <fieldset className={styles.quantityFields}>
      <legend>Quantity</legend>
      <label htmlFor={`${idPrefix}-system`}>
        Unit system
        <select
          id={`${idPrefix}-system`}
          value={measurementSystem}
          onChange={(event) =>
            onMeasurementSystemChange(
              event.currentTarget.value as MeasurementSystem
            )
          }
        >
          <option value="metric">Metric</option>
          <option value="imperial">Imperial</option>
        </select>
      </label>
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
    </fieldset>
  );
}
