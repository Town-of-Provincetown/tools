import { cloneElement, type ReactElement } from 'react';

/* Marks one answer as wrong and says why under it. */
export function FieldError({
  error,
  children
}: {
  error: string | null;
  children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
}) {
  const id = `${children.props.id}-error`;
  return (
    <>
      {cloneElement(children, error ? { 'aria-invalid': true, 'aria-describedby': id } : {})}
      {error && (
        <p role="alert" id={id}>
          {error}
        </p>
      )}
    </>
  );
}
