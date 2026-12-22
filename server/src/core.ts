import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';

export type Vehicle = 'bike' | 'rickshaw' | 'economy' | 'comfort' | 'premium';
export type Point = { lat: number; lng: number; label: string };
export type User = { id: string; phone: string; name?: string; driverApproved: boolean };
export type Offer = { id: string; driverId: string; fare: number };
export type Ride = {
  id: string; passengerId: string; pickup: Point; drop: Point; vehicle: Vehicle; fare: number;
  status: 'searching' | 'accepted' | 'arrived' | 'started' | 'completed' | 'cancelled';
  offers: Offer[]; driverId?: string; cancelReason?: string;
};

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const VEHICLES: Vehicle[] = ['bike', 'rickshaw', 'economy', 'comfort', 'premium'];

/** Working state in memory; firebase.ts keeps it in Firestore. */
export class Core {
  private otps = new Map<string, { code: string; expires: number; tries: number; sentAt: number }>();
  sessions = new Map<string, string>();
  users = new Map<string, User>();
  rides = new Map<string, Ride>();
  private sendSms: (phone: string, text: string) => Promise<void>;
  private now: () => number;

  constructor(sendSms: (phone: string, text: string) => Promise<void>, now: () => number = Date.now) {
    this.sendSms = sendSms;
    this.now = now;
  }

  async requestOtp(phone: string) {
    if (!/^\+923\d{9}$/.test(phone)) throw new AppError('Sahi number likhein: +923XXXXXXXXX');
    const old = this.otps.get(phone);
    if (old && this.now() - old.sentAt < 60_000) throw new AppError('1 minute baad dobara koshish karein', 429);
    const code = String(randomInt(100000, 1000000));
    await this.sendSms(phone, `Arif Wala code: ${code}`);
    this.otps.set(phone, { code: hash(code), expires: this.now() + 300_000, tries: 0, sentAt: this.now() });
  }

  /** The account is created only after the OTP is verified. */
  verifyOtp(phone: string, code: string) {
    const otp = this.otps.get(phone);
    if (!otp || otp.expires < this.now() || otp.tries >= 5) throw new AppError('Code expire ho gaya, naya mangwayein');
    otp.tries++;
    if (otp.code !== hash(code)) throw new AppError('Ghalat code');
    this.otps.delete(phone);
    let user = [...this.users.values()].find(u => u.phone === phone);
    if (!user) {
      user = { id: randomUUID(), phone, driverApproved: false };
      this.users.set(user.id, user);
    }
    const token = randomBytes(32).toString('hex');
    this.sessions.set(hash(token), user.id);
    return { token, user };
  }

  auth(token: string) {
    const user = this.users.get(this.sessions.get(hash(token)) ?? '');
    if (!user) throw new AppError('Dobara login karein', 401);
    return user;
  }

  setName(user: User, name: string) {
    if (typeof name !== 'string' || name.trim().length < 2) throw new AppError('Naam likhein');
    user.name = name.trim().slice(0, 60);
    return user;
  }

  createRide(user: User, input: { pickup: Point; drop: Point; vehicle: Vehicle; fare: number }) {
    const ok = (p: Point) => !!p && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && typeof p.label === 'string';
    if (!ok(input.pickup) || !ok(input.drop)) throw new AppError('Pickup aur drop chunein');
    if (!VEHICLES.includes(input.vehicle)) throw new AppError('Gaari chunein');
    this.checkFare(input.fare);
    const busy = [...this.rides.values()].some(r => r.passengerId === user.id && !['completed', 'cancelled'].includes(r.status));
    if (busy) throw new AppError('Aapki ek ride pehle se chal rahi hai', 409);
    const ride: Ride = {
      id: randomUUID(), passengerId: user.id, pickup: input.pickup, drop: input.drop,
      vehicle: input.vehicle, fare: input.fare, status: 'searching', offers: [],
    };
    this.rides.set(ride.id, ride);
    return ride;
  }

  openRides(driver: User) {
    this.checkDriver(driver);
    return [...this.rides.values()].filter(r => r.status === 'searching' && r.passengerId !== driver.id);
  }

  /** Driver accepts the passenger's fare (same amount) or counters with another. */
  offer(driver: User, rideId: string, fare: number) {
    this.checkDriver(driver);
    this.checkFare(fare);
    const ride = this.ride(rideId);
    if (ride.status !== 'searching' || ride.passengerId === driver.id) throw new AppError('Ride dastiyab nahin', 409);
    ride.offers = ride.offers.filter(o => o.driverId !== driver.id);
    ride.offers.push({ id: randomUUID(), driverId: driver.id, fare });
    return ride;
  }

  chooseOffer(user: User, rideId: string, offerId: string) {
    const ride = this.ride(rideId);
    if (ride.passengerId !== user.id) throw new AppError('Ijazat nahin', 403);
    const offer = ride.offers.find(o => o.id === offerId);
    if (ride.status !== 'searching' || !offer) throw new AppError('Offer dastiyab nahin', 409);
    const busy = [...this.rides.values()].some(r => r.driverId === offer.driverId && !['completed', 'cancelled'].includes(r.status));
    if (busy) throw new AppError('Driver doosri ride par hai', 409);
    Object.assign(ride, { driverId: offer.driverId, fare: offer.fare, status: 'accepted' });
    return ride;
  }

  advance(driver: User, rideId: string) {
    const ride = this.ride(rideId);
    if (ride.driverId !== driver.id) throw new AppError('Ijazat nahin', 403);
    const next = ({ accepted: 'arrived', arrived: 'started', started: 'completed' } as const)[ride.status as 'accepted'];
    if (!next) throw new AppError('Ye step mumkin nahin', 409);
    ride.status = next;
    return ride;
  }

  cancel(user: User, rideId: string, reason: string) {
    const ride = this.ride(rideId);
    if (ride.passengerId !== user.id) throw new AppError('Ijazat nahin', 403);
    if (!['searching', 'accepted', 'arrived'].includes(ride.status)) throw new AppError('Ab cancel nahin ho sakti', 409);
    Object.assign(ride, { status: 'cancelled', cancelReason: String(reason).slice(0, 200) });
    return ride;
  }

  view(user: User, rideId: string) {
    const ride = this.ride(rideId);
    if (ride.passengerId !== user.id && ride.driverId !== user.id) throw new AppError('Ijazat nahin', 403);
    return ride;
  }

  private ride(id: string) {
    const ride = this.rides.get(id);
    if (!ride) throw new AppError('Ride nahin mili', 404);
    return ride;
  }
  private checkDriver(u: User) { if (!u.driverApproved) throw new AppError('Driver approval zaroori hai', 403); }
  private checkFare(f: number) { if (!Number.isInteger(f) || f < 50 || f > 100_000) throw new AppError('Kiraya sahi likhein'); }
}
