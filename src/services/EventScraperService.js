import * as cheerio from 'cheerio';
import Event from '../models/Event.js';
/**
 * Service responsible for scraping event data from the external events website.
 * It extracts event links from the main page and full event details from each event page.
 */
export default class ScraperService {
  /**
   * Scrapes the main events page and returns event URLs.
   *
   * @param {string} url Website URL to scrape.
   * @returns {Promise<string[]>} List of scraped event URLs.
   */
  async scrapeEvents(url) {
    try {
      const response = await fetch(url);
      const html = await response.text();
      const parsedHtml = cheerio.load(html);
      return this.extractEventLinks(parsedHtml);
    } catch (error) {
      console.error('Error fetching events:', error);
      return [];
    }
  }
  /**
   * Extracts event links from parsed HTML.
   *
   * @param {Function} parsedHtml Cheerio parser loaded with HTML content.
   * @returns {string[]} List of full event URLs.
   */
  extractEventLinks(parsedHtml) {
    const events = new Set();
    parsedHtml('a.event-card__title-link').each((index, element) => {
      const link = parsedHtml(element).attr('href');
      if (link) {
        events.add(new URL(link, 'https://www.kaveikti.lt').href);
      }
    });
    return [...events];
  }
  /**
   * Scrapes a single event page and creates an Event model from the extracted data.
   *
   * @param {string} url Event page URL.
   * @returns {Promise<Event|null>} Event object if scraping succeeds, otherwise null.
   */
  async scrapeFullEventDetails(url) {
    try {
      const response = await fetch(url);
      const html = await response.text();
      const parsedHtml = cheerio.load(html);
      const data = JSON.parse(parsedHtml('script[type="application/ld+json"]').first().text());

      const title = data.name?.trim();
      const location = data.location?.address?.addressLocality;
      const date = new Date(data.startDate);
      // The first detail is the category with a city, e.g. "Koncertai Kaune"
      const type = parsedHtml('.event-details .event-detail__value')
        .first()
        .text()
        .trim()
        .split(' ')[0];

      // All of these are required by the database
      if (!title || !location || !type || Number.isNaN(date.getTime())) {
        console.error('Missing event data:', url);
        return null;
      }

      // The price may be a range such as "45.00 - 75.00 €", the lowest value is stored
      const priceText = parsedHtml('.event-ticket__price').first().text();
      const price = priceText.match(/\d+(\.\d+)?/)?.[0] ?? 0;

      return new Event(
        null,
        url,
        title,
        this.extractDescription(parsedHtml),
        location,
        date,
        price,
        type,
      );
    } catch (error) {
      console.error('Error fetching event details:', error);
      return null;
    }
  }
  /**
   * Extracts the event description, which uses either paragraphs or line breaks.
   *
   * @param {Function} parsedHtml Cheerio parser loaded with an event page.
   * @returns {string} Description text.
   */
  extractDescription(parsedHtml) {
    const description = parsedHtml('.event-description__content');
    description.find('br').replaceWith('\n');
    const paragraphs = description
      .find('p')
      .map((index, element) => parsedHtml(element).text().trim())
      .get()
      .filter(Boolean);
    return paragraphs.length ? paragraphs.join('\n\n') : description.text().trim();
  }
}
