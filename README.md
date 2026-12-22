# Arif Wala - Phase 1 (pehla hissa)

## Bana hua
- Server: OTP login, naam, City Ride booking, driver offer/counter, trip status, cancel
- Mobile: login, map se pickup/drop, kiraya, offers, status, logo
- Firebase Firestore se connection (server/src/firebase.ts), rules (firestore.rules)

## Baqi
- Asli Firebase project par test; server ki sirf EK copy chalayein
- Asli SMS provider, login yaad rakhna
- Photo aur CNIC, driver screens, admin panel, penalty, radar, live tracking
- Phase 2-4 ki baqi services, Play Store AAB

## Chalana
Firebase:
  1. console.firebase.google.com par project banayein, Firestore Database on karein
  2. Rules tab mein firestore.rules paste karke Publish karein
  3. Project settings > Service accounts > Generate new private key
     (ye file secret hai: GitHub ya chat mein kabhi nahin)
Server (Node 22):
  cd server && npm install && npm test
  GOOGLE_APPLICATION_CREDENTIALS=/poora/path/key.json DEV_OTP=1 npm start
Mobile (internet chahiye):
  cd mobile
  npm install expo
  npx expo install react react-native react-native-maps
  EXPO_PUBLIC_API_URL=http://<computer-IP>:3000 npx expo start
Mobile code abhi test nahin hua. APK/AAB mein Google Maps API key bhi lagani hogi.
Asli users ke liye server HTTPS par rakhein.
