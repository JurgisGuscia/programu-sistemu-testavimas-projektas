import { jest } from '@jest/globals';
import * as cheerio from 'cheerio';
import ScraperService from '../../../src/services/EventScraperService.js';

describe('ScraperService', () => {
  let service;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ScraperService();
  });

  function mockEventPage({
    data = {},
    category = 'Koncertai Vilniuje',
    description = '<p>First paragraph.</p><p>Second paragraph.</p>',
    price = '15.00 €',
  } = {}) {
    const jsonLd = JSON.stringify({
      name: 'Test Event ',
      startDate: '2026-06-01T18:00:00+03:00',
      location: { address: { addressLocality: 'Vilnius' } },
      ...data,
    });
    global.fetch = jest.fn().mockResolvedValue({
      text: jest.fn().mockResolvedValue(`
        <script type="application/ld+json">${jsonLd}</script>
        <div class="event-description__content">${description}</div>
        <div class="event-details">
          <span class="event-detail__value">${category}</span>
          <span class="event-detail__value">Some Venue</span>
        </div>
        <span class="event-ticket__price">${price}</span>
      `),
    });
  }

  const scrapeTestEvent = () =>
    service.scrapeFullEventDetails('https://www.kaveikti.lt/renginys/test-event');

  test('extractEventLinks returns full event URLs from event cards', () => {
    // Tests extracting event links, ignoring footer links and duplicates.
    const html = `
      <a class="event-card__title-link" href="/renginys/event-one">Event one</a>
      <a class="event-card__title-link" href="https://www.kaveikti.lt/renginys/event-two">Two</a>
      <a class="event-card__title-link" href="/renginys/event-one">Event one again</a>
      <a class="footer-event__title-link" href="/renginys/footer-event">Footer</a>
    `;

    const parsedHtml = cheerio.load(html);

    const result = service.extractEventLinks(parsedHtml);

    expect(result).toEqual([
      'https://www.kaveikti.lt/renginys/event-one',
      'https://www.kaveikti.lt/renginys/event-two',
    ]);
  });

  test('extractEventLinks skips event cards without href', () => {
    // Tests that invalid event cards without links are ignored.
    const html = `
      <a class="event-card__title-link">Missing href</a>
      <a class="event-card__title-link" href="/renginys/event-two">Event two</a>
    `;

    const parsedHtml = cheerio.load(html);

    const result = service.extractEventLinks(parsedHtml);

    expect(result).toEqual(['https://www.kaveikti.lt/renginys/event-two']);
  });

  test('scrapeEvents fetches page HTML and returns extracted event links', async () => {
    // Tests that scrapeEvents fetches HTML and delegates link extraction correctly.
    global.fetch = jest.fn().mockResolvedValue({
      text: jest.fn().mockResolvedValue(`
        <a class="event-card__title-link" href="/renginys/test-event">Test event</a>
      `),
    });

    const result = await service.scrapeEvents('https://www.kaveikti.lt');

    expect(global.fetch).toHaveBeenCalledWith('https://www.kaveikti.lt');
    expect(result).toEqual(['https://www.kaveikti.lt/renginys/test-event']);
  });

  test('scrapeEvents returns empty array when fetch fails', async () => {
    // Tests error handling when the events page cannot be fetched.
    global.fetch = jest.fn().mockRejectedValue(new Error('Fetch failed'));

    const result = await service.scrapeEvents('https://www.kaveikti.lt');

    expect(result).toEqual([]);
  });

  test('scrapeFullEventDetails returns Event model from event details page', async () => {
    // Tests extraction of title, description, location, date, price, and type.
    mockEventPage();

    const result = await scrapeTestEvent();

    expect(result).not.toBeNull();
    expect(result.url).toBe('https://www.kaveikti.lt/renginys/test-event');
    expect(result.title).toBe('Test Event');
    expect(result.content).toBe('First paragraph.\n\nSecond paragraph.');
    expect(result.location).toBe('Vilnius');
    expect(result.date).toEqual(new Date('2026-06-01T18:00:00+03:00'));
    expect(result.price).toBe('15.00');
    expect(result.type).toBe('Koncertai');
  });

  test('scrapeFullEventDetails reads description written with line breaks', async () => {
    mockEventPage({ description: 'First line.<br>Second line.' });

    const result = await scrapeTestEvent();

    expect(result.content).toBe('First line.\nSecond line.');
  });

  test('scrapeFullEventDetails uses the lowest value of a price range', async () => {
    mockEventPage({ price: '45.00 - 75.00 €' });

    const result = await scrapeTestEvent();

    expect(result.price).toBe('45.00');
  });

  test('scrapeFullEventDetails uses price 0 when no price is shown', async () => {
    // Tests default price value when no price information exists.
    mockEventPage({ price: '' });

    const result = await scrapeTestEvent();

    expect(result.price).toBe(0);
  });

  test.each([
    ['title', { data: { name: '' } }],
    ['location', { data: { location: {} } }],
    ['date', { data: { startDate: 'invalid' } }],
    ['category', { category: '' }],
  ])('scrapeFullEventDetails returns null when %s is missing', async (field, page) => {
    mockEventPage(page);

    expect(await scrapeTestEvent()).toBeNull();
  });

  test('scrapeFullEventDetails returns null when fetch fails', async () => {
    // Tests error handling when event details page cannot be fetched.
    global.fetch = jest.fn().mockRejectedValue(new Error('Fetch failed'));

    const result = await service.scrapeFullEventDetails('https://www.kaveikti.lt/renginys/missing');

    expect(result).toBeNull();
  });
});
