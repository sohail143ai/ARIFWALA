import { createServer, type IncomingMessage } from 'node:http';
import { AppError, Core } from './core.ts';
import { connectFirestore, firestoreSync } from './firebase.ts';

// Real SMS provider goes here. Codes are printed only when DEV_OTP=1.
const core = new Core(async (phone, text) => {
  if (process.env.DEV_OTP !== '1') throw new AppError('SMS provider abhi set nahin', 503);
  console.log(`[dev sms] ${phone}: ${text}`);
});

const sync = await firestoreSync(core, await connectFirestore());

async function body(req: IncomingMessage): Promise<any> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new AppError('Request bari hai', 413);
  }
  try { return JSON.parse(raw || '{}') ?? {}; } catch { throw new AppError('Ghalat data'); }
}

createServer(async (req, res) => {
  const send = async (status: number, data: unknown) => {
    try { if (req.method === 'POST') await sync(); }
    catch (e) { console.error(e); status = 500; data = { error: 'Database masla' }; }
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  try {
    const path = new URL(req.url!, 'http://x').pathname;
    const route = `${req.method} ${path}`;
    const b = req.method === 'POST' ? await body(req) : {};
    if (route === 'POST /otp/request') { await core.requestOtp(b.phone); return send(200, { ok: true }); }
    if (route === 'POST /otp/verify') return send(200, core.verifyOtp(b.phone, b.code));

    const user = core.auth((req.headers.authorization ?? '').replace('Bearer ', ''));
    if (route === 'POST /me') return send(200, core.setName(user, b.name));
    if (route === 'POST /rides') return send(201, core.createRide(user, b));
    if (route === 'GET /rides/open') return send(200, core.openRides(user));

    const [, id, action] = path.match(/^\/rides\/([\w-]+)(?:\/(\w+))?$/) ?? [];
    if (id && !action && req.method === 'GET') return send(200, core.view(user, id));
    if (id && req.method === 'POST') {
      if (action === 'offer') { core.offer(user, id, b.fare); return send(200, { ok: true }); }
      if (action === 'choose') return send(200, core.chooseOffer(user, id, b.offerId));
      if (action === 'advance') return send(200, core.advance(user, id));
      if (action === 'cancel') return send(200, core.cancel(user, id, b.reason));
    }
    send(404, { error: 'Not found' });
  } catch (e) {
    if (e instanceof AppError) return send(e.status, { error: e.message });
    console.error(e);
    send(500, { error: 'Server error' });
  }
}).listen(Number(process.env.PORT ?? 3000), () => console.log('Arif Wala API ready'));
