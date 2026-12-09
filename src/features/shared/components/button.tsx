import type { ComponentProps } from 'react';

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary';
};

export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
  const colors = variant === 'primary' ? 'bg-accent text-white' : 'bg-transparent text-accent';

  return (
    <button
      {...props}
      className={`inline-block cursor-pointer rounded-md border border-accent px-4 py-2 font-semibold disabled:cursor-default disabled:opacity-65 ${colors} ${className ?? ''}`}
    />
  );
}
