import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { api, setToken } from './src/api';

const VEHICLES = ['bike', 'rickshaw', 'economy', 'comfort', 'premium'];
const run = (fn: () => Promise<void>) => () => fn().catch(e => Alert.alert('Arif Wala', e.message));

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable style={s.button} onPress={onPress}><Text style={s.buttonText}>{title}</Text></Pressable>;
}

export default function App() {
  const [step, setStep] = useState<'phone' | 'code' | 'name' | 'book' | 'ride'>('phone');
  const [phone, setPhone] = useState('+92');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [fare, setFare] = useState('');
  const [vehicle, setVehicle] = useState('economy');
  const [points, setPoints] = useState<{ latitude: number; longitude: number }[]>([]);
  const [ride, setRide] = useState<any>(null);

  useEffect(() => {
    if (step !== 'ride' || !ride) return;
    const t = setInterval(() => api(`/rides/${ride.id}`).then(setRide).catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [step, ride?.id]);

  const toPoint = (i: number, label: string) => ({ lat: points[i]?.latitude, lng: points[i]?.longitude, label });

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Image source={require('./assets/icon.png')} style={s.logo} />
        <Text style={s.title}>عارف والا ایپ{'\n'}Arifwala App</Text>

        {step === 'phone' && <>
          <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Button title="Code bhejein" onPress={run(async () => { await api('/otp/request', { phone }); setStep('code'); })} />
        </>}

        {step === 'code' && <>
          <TextInput style={s.input} value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="6 digit code" />
          <Button title="Tasdeeq" onPress={run(async () => {
            const r = await api('/otp/verify', { phone, code });
            setToken(r.token);
            setStep(r.user.name ? 'book' : 'name');
          })} />
          <Button title="Number badlein" onPress={() => setStep('phone')} />
        </>}

        {step === 'name' && <>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Aapka naam" />
          <Button title="Aage" onPress={run(async () => { await api('/me', { name }); setStep('book'); })} />
        </>}

        {step === 'book' && <>
          <Text style={s.text}>Map par pehle pickup, phir drop dabayein</Text>
          <MapView style={s.map}
            initialRegion={{ latitude: 30.29, longitude: 73.066, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
            onPress={e => { const c = e.nativeEvent.coordinate; setPoints(p => (p.length === 1 ? [...p, c] : [c])); }}>
            {points.map((p, i) => <Marker key={i} coordinate={p} title={i ? 'Drop' : 'Pickup'} />)}
          </MapView>
          {VEHICLES.map(v => <Button key={v} title={v === vehicle ? `✓ ${v}` : v} onPress={() => setVehicle(v)} />)}
          <TextInput style={s.input} value={fare} onChangeText={setFare} keyboardType="number-pad" placeholder="Aapka kiraya (Rs)" />
          <Button title="Driver talash karein" onPress={run(async () => {
            setRide(await api('/rides', { pickup: toPoint(0, 'Pickup'), drop: toPoint(1, 'Drop'), vehicle, fare: Number(fare) }));
            setStep('ride');
          })} />
        </>}

        {step === 'ride' && ride && <>
          <Text style={s.text}>Status: {ride.status} | Rs {ride.fare}</Text>
          {ride.status === 'searching' && ride.offers.map((o: any) =>
            <Button key={o.id} title={`Rs ${o.fare} qabool karein`}
              onPress={run(async () => setRide(await api(`/rides/${ride.id}/choose`, { offerId: o.id })))} />)}
          {['searching', 'accepted', 'arrived'].includes(ride.status) &&
            <Button title="Ride cancel" onPress={run(async () => {
              await api(`/rides/${ride.id}/cancel`, { reason: 'Passenger ne cancel ki' });
              setStep('book');
            })} />}
          {['completed', 'cancelled'].includes(ride.status) && <Button title="Nayi ride" onPress={() => setStep('book')} />}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10284A' },
  content: { padding: 20, gap: 12 },
  logo: { width: 140, height: 140, alignSelf: 'center', borderRadius: 24 },
  title: { color: '#E8C466', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  text: { color: '#fff', fontSize: 16 },
  input: { backgroundColor: '#fff', borderRadius: 10, padding: 14, fontSize: 16 },
  button: { backgroundColor: '#E8C466', borderRadius: 24, padding: 14, alignItems: 'center' },
  buttonText: { color: '#10284A', fontWeight: '700' },
  map: { height: 300, borderRadius: 12 },
});
