import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SuggestInput, { type SuggestItem } from './SuggestInput';
import { mentionedOptions, personKey, splitAuthor } from '@/app/lib/arabic-text';

const countries: SuggestItem[] = [{ id: 1, name: 'مصر', count: 4 }, { id: 2, name: 'إيران' }, { id: 3, name: 'المغرب' }];

function Harness({ options = countries, person = false, onPending }: { options?: SuggestItem[]; person?: boolean; onPending?: (text: string) => void }) {
  const [items, setItems] = React.useState<SuggestItem[]>([]);
  return (
    <>
      <label htmlFor="field">حقل</label>
      <SuggestInput id="field" noun="قيمة" items={items} options={options} onChange={setItems} onPendingChange={onPending}
        person={person} parse={person ? splitAuthor : undefined} />
      <output data-testid="value">{JSON.stringify(items.map(({ id, name }) => [id ?? null, name]))}</output>
      <button type="button">خارج</button>
    </>
  );
}
const value = () => JSON.parse(screen.getByTestId('value').textContent ?? '[]');

describe('SuggestInput', () => {
  it('suggests a used value from its first letters and picks it with Enter', async () => {
    render(<Harness />);
    await userEvent.type(screen.getByRole('combobox'), 'مص');
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['مصر4 مقالات', 'إضافة «مص»']);
    await userEvent.keyboard('{Enter}');
    expect(value()).toEqual([[1, 'مصر']]);
  });

  it('matches regardless of hamza and does not offer a duplicate', async () => {
    render(<Harness />);
    await userEvent.type(screen.getByRole('combobox'), 'ايران');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await userEvent.click(screen.getByRole('option', { name: 'إيران' }));
    expect(value()).toEqual([[2, 'إيران']]);
  });

  it('adds several values, including new ones, and removes the last with Backspace', async () => {
    render(<Harness />);
    const input = screen.getByRole('combobox');
    await userEvent.type(input, 'السنغال{Enter}المغرب،');
    expect(value()).toEqual([[null, 'السنغال'], [3, 'المغرب']]);
    await userEvent.type(input, '{Backspace}');
    expect(value()).toEqual([[null, 'السنغال']]);
  });

  it('keeps a clearly new value on blur but never a half-typed one', async () => {
    const onPending = jest.fn();
    render(<Harness onPending={onPending} />);
    const input = screen.getByRole('combobox');
    await userEvent.type(input, 'تشاد');
    await userEvent.click(screen.getByText('خارج'));
    expect(value()).toEqual([[null, 'تشاد']]);
    await userEvent.type(input, 'مص');
    await userEvent.click(screen.getByText('خارج'));
    expect(value()).toEqual([[null, 'تشاد']]);
    expect(onPending).toHaveBeenLastCalledWith('مص');
  });

  it('points out a likely misspelling of a registered author', async () => {
    render(<Harness person options={[{ id: 9, name: 'د. طارق الحمودي', detail: 'المغرب' }]} />);
    await userEvent.type(screen.getByRole('combobox'), 'طارق الحمدي');
    expect(screen.getByText('هل تقصد هذا؟')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('combobox'));
    await userEvent.type(screen.getByRole('combobox'), 'الدكتور طارق الحمّودي{Enter}');
    expect(value()).toEqual([[9, 'د. طارق الحمودي']]);
  });
});

describe('arabic text helpers', () => {
  it('normalises people and finds whole-word mentions only', () => {
    expect(personKey('د. عبد الله بريك')).toBe(personKey('عبدالله بريك'));
    expect(splitAuthor('د. محمد أبو عمر – مصر')).toEqual({ name: 'د. محمد أبو عمر', detail: 'مصر' });
    expect(mentionedOptions(countries, 'التصوف في مصر وإيران').map((item) => item.name)).toEqual(['مصر', 'إيران']);
    expect(mentionedOptions(countries, 'مصرف مركزي')).toEqual([]);
  });
});
