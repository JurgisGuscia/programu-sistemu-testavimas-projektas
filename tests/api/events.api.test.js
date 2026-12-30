import { jest } from '@jest/globals';
import request from 'supertest';

// Only the database and the weather service are replaced, so requests go through
// the real routes, controller, repositories, models and formatter.
const mockExecute = jest.fn();

jest.unstable_mockModule('../../src/config/db.js', () => ({
  default: { execute: mockExecute },
}));

const { default: app } = await import('../../src/app.js');

const eventRow = {
  id: 1,
  url: 'https://www.kaveikti.lt/renginys/test-event',
  title: 'Test Event',
  content: 'Description',
  location: 'Vilnius',
  date: new Date('2030-06-01T15:00:00Z'),
  price: '10.00',
  type: 'Koncertai',
  likes: 3,
};

function mockDatabase({ events = [eventRow], geolocation = true, affectedRows = 1 } = {}) {
  mockExecute.mockImplementation(async (sql) => {
    if (sql.includes('UPDATE events')) return [{ affectedRows }];
    if (sql.includes('FROM geolocations')) {
      return [geolocation ? [{ location: 'Vilnius', latitude: 54.69, longitude: 25.28 }] : []];
    }
    if (sql.includes('DISTINCT location')) return [[{ location: 'Vilnius' }]];
    if (sql.includes('DISTINCT type')) return [[{ type: 'Koncertai' }]];
    return [events];
  });
}

function mockWeatherApi({ ok = true } = {}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    json: async () => ({
      hourly_units: {},
      hourly: {
        time: ['2030-06-01T12:00'],
        temperature_2m: [21],
        relative_humidity_2m: [50],
        apparent_temperature: [20],
        rain: [0],
        cloud_cover: [10],
        wind_speed_10m: [5],
        wind_direction_10m: [180],
      },
    }),
  });
}

describe('Events API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockDatabase();
    mockWeatherApi();
  });

  describe('GET /events', () => {
    test('returns events with HATEOAS links and a cache header', async () => {
      const res = await request(app).get('/events');

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('public, max-age=3600');
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].data).toMatchObject({ id: 1, title: 'Test Event' });
      expect(res.body.data[0]._links.self.href).toBe('/events/1');
      expect(res.body._links.filteredEvents.locations).toEqual(['/events?location=Vilnius']);
      expect(res.body._links.filteredEvents.types).toEqual(['/events?type=Koncertai']);
    });

    test('returns an empty list when there are no upcoming events', async () => {
      mockDatabase({ events: [] });

      const res = await request(app).get('/events');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    test.each(['location', 'type'])('passes the %s filter as a query parameter', async (filter) => {
      const value = "x' OR '1'='1";

      const res = await request(app)
        .get('/events')
        .query({ [filter]: value });

      expect(res.status).toBe(200);
      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining(`AND ${filter} = ?`), [
        value,
      ]);
    });

    test('returns 500 without internal details when the database fails', async () => {
      mockExecute.mockRejectedValue(new Error('Connection refused'));

      const res = await request(app).get('/events');

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: 'Failed to fetch events' });
    });
  });

  describe('GET /events/:id', () => {
    test('returns event details with a weather forecast', async () => {
      const res = await request(app).get('/events/1');

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('public, max-age=86400');
      expect(res.body.data.title).toBe('Test Event');
      expect(res.body.weatherForecast.Weather_forecast[0]).toContain('Temperature: 21');
    });

    test.each(['0', '-1', '1.5', 'abc'])('returns 400 for the invalid id "%s"', async (id) => {
      const res = await request(app).get(`/events/${id}`);

      expect(res.status).toBe(400);
      expect(mockExecute).not.toHaveBeenCalled();
    });

    test('returns 404 when the event does not exist', async () => {
      mockDatabase({ events: [] });

      const res = await request(app).get('/events/999');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Event not found' });
    });

    test('still returns the event when the weather service fails', async () => {
      mockWeatherApi({ ok: false });

      const res = await request(app).get('/events/1');

      expect(res.status).toBe(200);
      expect(res.body.weatherForecast).toEqual({ error: 'Weather data failed to load' });
    });

    test('still returns the event when its location has no coordinates', async () => {
      mockDatabase({ geolocation: false });

      const res = await request(app).get('/events/1');

      expect(res.status).toBe(200);
      expect(res.body.weatherForecast).toEqual({ error: 'Weather data failed to load' });
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /events/:id/like', () => {
    test('increases likes and disables caching', async () => {
      const res = await request(app).patch('/events/1/like');

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.message).toBe('Event liked');
      expect(mockExecute).toHaveBeenCalledWith(expect.stringContaining('SET likes = likes + 1'), [
        1,
      ]);
    });

    test.each(['0', '-1', '1.5', 'abc'])('returns 400 for the invalid id "%s"', async (id) => {
      const res = await request(app).patch(`/events/${id}/like`);

      expect(res.status).toBe(400);
      expect(mockExecute).not.toHaveBeenCalled();
    });

    test('returns 404 when the event does not exist', async () => {
      mockDatabase({ affectedRows: 0 });

      const res = await request(app).patch('/events/999/like');

      expect(res.status).toBe(404);
    });
  });
});
