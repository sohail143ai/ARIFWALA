import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Core } from '../src/core.ts';

async function login(core: Core, sms: string[], phone: string) {
  await core.requestOtp(phone);
  return core.verifyOtp(phone, sms.at(-1)!.match(/\d{6}/)![0]).user;
}

test('OTP then booking, counter offer, trip', async () => {
  const sms: string[] = [];
  const core = new Core(async (_p, t) => { sms.push(t); });
  await core.requestOtp('+923001111111');
  assert.equal(core.users.size, 0);
  assert.throws(() => core.verifyOtp('+923001111111', '000000'));
  const passenger = core.verifyOtp('+923001111111', sms[0].match(/\d{6}/)![0]).user;
  const driver = await login(core, sms, '+923002222222');
  const p = { lat: 30.29, lng: 73.06, label: 'A' };
  const ride = core.createRide(passenger, { pickup: p, drop: p, vehicle: 'economy', fare: 200 });
  assert.throws(() => core.offer(driver, ride.id, 250), /approval/);
  driver.driverApproved = true;
  core.offer(driver, ride.id, 250);
  assert.throws(() => core.chooseOffer(driver, ride.id, ride.offers[0].id));
  core.chooseOffer(passenger, ride.id, ride.offers[0].id);
  assert.equal(ride.fare, 250);
  core.advance(driver, ride.id); core.advance(driver, ride.id);
  assert.throws(() => core.cancel(passenger, ride.id, 'x'));
  core.advance(driver, ride.id);
  assert.equal(ride.status, 'completed');
});
