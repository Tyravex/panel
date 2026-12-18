import { notificationSocketOrigin } from '../realtime/notification-origin';
describe('Notification socket origin policy', () => {
  const previous = process.env.CORS_ORIGIN;
  afterEach(() => {
    if (previous === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previous;
  });
  it('uses the configured frontend origin instead of a hard-coded development host', () => {
    process.env.CORS_ORIGIN =
      'https://panel.example.test,http://127.0.0.1:18080';
    for (const origin of [
      'https://panel.example.test',
      'http://127.0.0.1:18080',
    ]) {
      const callback = jest.fn();
      notificationSocketOrigin(origin, callback);
      expect(callback).toHaveBeenCalledWith(null, true);
    }
  });
  it('rejects a foreign or null browser origin', () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    for (const origin of ['https://untrusted.example', 'null']) {
      const callback = jest.fn();
      notificationSocketOrigin(origin, callback);
      expect(callback).toHaveBeenCalledWith(null, false);
    }
  });
  it('fails closed for malformed configuration', () => {
    process.env.CORS_ORIGIN = 'https://user:password@panel.example.test';
    const callback = jest.fn();
    notificationSocketOrigin('https://panel.example.test', callback);
    expect(callback).toHaveBeenCalledWith(null, false);
  });
});
