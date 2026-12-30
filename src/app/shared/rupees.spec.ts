import { Money, Rupees } from './rupees';

describe('Rupees', () => {
  it.each<[Money['amount'], string]>([
    ['0.00', '₹0.00'],
    ['1700.00', '₹1,700.00'],
    ['120000.50', '₹1,20,000.50'],
    // A JavaScript number would turn this into …992.00.
    ['9007199254740993.01', '₹9,00,71,99,25,47,40,993.01'],
  ])('shows %s as %s', (amount, shown) => {
    expect(new Rupees().transform({ amount, currency: 'INR' })).toBe(shown);
  });
});
