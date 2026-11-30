// Veri indirme sunucusu yogunken baglantiyi reddedebiliyor: ag hatasinda ve gecici durum kodlarinda
// artan araliklarla yeniden denenir. Kalici hatalar (404 gibi) hemen doner.
const USER_AGENT = 'Pedalya data pipeline (https://github.com/sezginozdemir/pedalya-data)';

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchWithRetry(url, options = {}, { attempts = 7, delayMs = 30000, fetcher = fetch, sleep = wait, onRetry } = {}) {
  for (let attempt = 1; ; attempt++) {
    let res = null;
    let reason;
    try {
      res = await fetcher(url, { ...options, headers: { 'User-Agent': USER_AGENT, ...options.headers } });
      if (res.status !== 429 && res.status < 500) return res;
      reason = `HTTP ${res.status}`;
    } catch (err) {
      reason = err.cause?.code ?? err.message;
    }
    if (attempt === attempts) {
      if (res) return res;
      throw new Error(`Baglanti kurulamadi (${reason}): ${url}`);
    }
    onRetry?.(reason, attempt);
    await sleep(delayMs * attempt);
  }
}
