import { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-solid' | 'on-dark';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'btn-eh-primary',
  secondary: 'btn-eh-paper',
  danger: 'btn-eh-danger',
  'danger-solid': 'btn-eh-danger-solid',
  'on-dark': 'btn-eh-on-dark',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'btn-eh-sm h-9 px-3.5 text-xs',
  md: 'h-11 px-5 text-sm',
  lg: 'h-[52px] px-7 text-base',
  icon: 'btn-eh-sm h-9 w-9 p-0',
};

/**
 * Reusable EventHub button built on the approved rectangular tactile button system
 * (5px radius, 1.5px solid black border, offset black shadow, physical press animation).
 */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn-eh ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    />
  );
}
