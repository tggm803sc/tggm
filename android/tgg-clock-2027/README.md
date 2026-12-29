# TGG Clock 2027 — Android 0.3.0 Preview

Original black-and-gold offline clock with Android system alarms, repeat schedules, 5-minute snooze, dismiss, alarm notification actions, a home-screen clock widget, bedside display, world clocks, timer, and stopwatch.

## Build
Requires JDK 17, Gradle 8.7, Android SDK platform 34 and Android build-tools 34.0.0.
From this directory run `gradle --no-daemon assembleDebug`. APK: `app/build/outputs/apk/debug/app-debug.apk`.
No external runtime service or Internet permission is required. No paid API.

## Android installation & alarm test
1. Install the signed debug APK and open TGG Clock.
2. In Clock settings, tap Alarm permissions. Allow notifications and Alarms & reminders when Android presents the options.
3. Create a one-time alarm for 2 minutes from now; verify it is shown as scheduled. Lock your device and wait.
4. Confirm alarm sound/vibration and notification controls, snooze for 5 minutes, then dismiss. On Android 13+ notification permission is needed for the normal notification controls.
5. Add the TGG Clock widget from the launcher widget picker.
6. Confirm daily/weekday/weekend schedules persist after app restart, and after a device reboot and unlock.
7. Do not depend on this debug build for important alarms until tested on your device. Force-stopping the app, revoking exact alarm permission, device policy, volume/DND/notification settings, or OEM restrictions can prevent alarm delivery. No alarms while the device is powered off. Stopwatch/countdown are in-app features, not native background timers.

## 0.3.0 preview features
- Six original selectable watch faces, saved locally (Signature Gold, Midnight Blue, Platinum, Emerald, Crimson, Digital Matrix).
- Star AI local command parser with typed input and optional on-device Android speech recognition (Android 12+ and a supported speech service). No paid API, no network speech fallback. Alarm commands draft an alarm for explicit Save confirmation.
- Personal alarm audio through Android's document picker, with persisted read access, four-second preview, and system alarm fallback when the chosen file is unavailable.
- Big-screen / casting-friendly mode alongside bedside mode. This is not a Tizen TV app.
- Separate preview application ID: com.tgg.clock.preview; the working previous app is unaffected. Preview alarms and preferences are separate. If testing a scheduled alarm, avoid scheduling both apps for the same time.

No Wear OS native companion, synchronized calendar, cloud sync or full conversational AI is implemented yet. Physical microphone recognition and personal music playback must be tested on device.
