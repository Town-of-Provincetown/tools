export interface Choice<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Choices<T extends string>({
  items,
  value,
  onChange,
  label
}: {
  items: Array<Choice<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="wb-choices" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item.id} type="button" aria-pressed={item.id === value} onClick={() => onChange(item.id)}>
          {item.label}
          {item.count != null && ` (${item.count})`}
        </button>
      ))}
    </div>
  );
}
