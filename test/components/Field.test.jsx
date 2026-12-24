import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Phone } from 'lucide-react';
import { Field } from '../../src/components/forms/Field';

vi.mock('../../src/lib/supabase', () => ({ supabase: {} }));
afterEach(cleanup);

describe('Field', () => {
  it('labels its input and displays the hint', () => {
    render(<Field id="phone" label="Phone" hint="Use your mobile number" icon={Phone}><input id="phone" /></Field>);
    expect(screen.getByLabelText('Phone')).toBeTruthy();
    expect(screen.getByText('Use your mobile number')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Phone').id).toBe('phone');
    expect(screen.getByLabelText('Phone').tagName).toBe('INPUT');
  });

  it('shows the field error instead of the hint', () => {
    render(<Field id="phone" label="Phone" hint="Use your mobile number" error="Invalid number"><input id="phone" /></Field>);
    expect(screen.getByRole('alert').textContent).toContain('Invalid number');
    expect(screen.getByRole('alert').id).toBe('phone-error');
    expect(screen.queryByText('Use your mobile number')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Phone' })).toBeTruthy();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
});
