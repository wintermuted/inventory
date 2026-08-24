import { normalizeName } from '@inventory/domain';

interface DefrostTimeFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function requiresDefrost(storageLocation: string): boolean {
  return normalizeName(storageLocation) === 'freezer';
}

export function formatDefrostTime(minutes: number | null): string {
  if (minutes === null) {
    return 'Not set';
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes === 0
    ? `${hours} hr`
    : `${hours} hr ${remainingMinutes} min`;
}

export function DefrostTimeField({
  value,
  onChange,
}: DefrostTimeFieldProps) {
  return (
    <label>
      Defrost time required (minutes)
      <input
        min="1"
        required
        step="1"
        type="number"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}
