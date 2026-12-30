/**
 * Helper functions for event prices.
 */
export default class PriceService {
  isFree(price) {
    return Number(price) === 0;
  }

  format(price) {
    return this.isFree(price) ? 'Nemokamai' : `${Number(price).toFixed(2)} €`;
  }

  applyDiscount(price, percent) {
    return Number(price) * (1 - percent / 100);
  }
}
