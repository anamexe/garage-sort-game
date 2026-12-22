# Tiffin Sort (starter)

Needs Node.js 24 or newer.

## Play in the browser
    npm install
    npm run dev

## Check the rules
    npm test

## Run on Android (needs Android Studio)
First time only:

    npm run build
    npx cap add android

Every time after:

    npm run android

Then press Run in Android Studio.

## Files
- src/logic.ts      rules and level creation
- src/GameScene.ts  drawing and tapping
- src/main.ts       game setup

## iPhone (needs a Mac with Xcode)
    npm install @capacitor/ios
    npm run build
    npx cap add ios
    npx cap open ios
