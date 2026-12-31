# OpenPlan3D Android (MVP)

Companion Android app for the web editor. It measures one room with **ARCore** and hands the
prepared RoomPlan JSON to the web editor, where the plan is edited, furnished and exported.
There is no second plan editor here and no LiDAR.

## What it does

- Point the camera at the floor, tap **Add corner** on each corner of the room, then **Close room**.
- The review screen previews the outline and lets you set the room name, ceiling height and wall
  thickness.
- **Send to web editor** posts the JSON to `https://app.openplan3d.com/api/handoffs`; the response
  code opens `https://app.openplan3d.com/editor?import=CODE` in the browser. The same flow as the
  iPhone app, but the corners come from ARCore plane hit-testing instead of RoomPlan/LiDAR.
- **Save JSON** writes an `openplanPrepared` file through Android's file picker; **Share JSON** opens
  Android's share sheet with the same file. Import it with **File → Import JSON** or
  **Build → Import RoomPlan**.
- The payload has four arrays of the five RoomPlan element lists, one wall per measured edge (length,
  height, thickness and a 4×4 transform) and one section named after the room. The outline is
  centred on its centroid. It validates with the web's `validateRoomPlan` and imports as one
  editable room; doors, windows, furniture, colours and photos are added in the web editor.

## Limitations (MVP)

- One room per capture, manual corners. Multi-room stitching, automatic wall recognition and
  openings are later work; **Add to this plan** in the web can merge separate captures.
- ARCore is required on the phone. It works on many, not all, Android devices and needs a physical
  device with a working camera; the default Android emulator has no ARCore.
- ARCore is plane tracking, not LiDAR: corners are taken from the floor plane under the centre
  reticle, so the phone needs a moment to find the floor and the result is as accurate as the
  tracking and the taps.
- The web handoff needs the production endpoint's link-sharing configuration
  (`HANDOFF_UPLOADS_ENABLED` and a storage bucket). If it is unavailable, save the JSON and import
  it manually; the app says so.
- No API keys or images leave the phone: only the generated geometry JSON is posted.

## Build and test

Requirements: JDK 17, Android SDK platform 34 and build-tools 34.0.0 (Android Studio or command
line), and network access the first time Gradle downloads AGP 8.5.2, Kotlin 1.9.24, ARCore and
AndroidX.

```sh
cd android
./gradlew :app:assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew :app:testDebugUnitTest    # RoomPlanBuilder and HandoffClient tests
```

The Gradle wrapper downloads Gradle 8.7. `ANDROID_HOME` (or `local.properties` with
`sdk.dir=...`) must point at the Android SDK. On Windows use `gradlew.bat` for the same tasks.

The unit tests read `../../tests/fixtures/android-room-handoff.json` (relative to `android/app`)
from the web repository: the same fixture is imported by `tests/android-handoff.test.ts` on the
web side. If the builder or format changes, regenerate that fixture and run both tests.

## Layout

- `RoomPlanBuilder.kt` — pure Kotlin: cleans/centres the corners, validates the simple polygon and
  writes the prepared RoomPlan JSON.
- `HandoffClient.kt` — posts the JSON and builds the editor link.
- `MainActivity.kt` — ARCore session, camera background renderer, centre hit-test and corner list.
- `ReviewActivity.kt` — preview, room settings, upload/save.
- `ArBackgroundRenderer.kt`, `DisplayRotationHelper.kt`, `ReticleView.kt`, `PlanPreviewView.kt` —
  the AR surface and the small 2D preview.

The app's visible strings are in `res/values/strings.xml` (English) and `res/values-es/strings.xml`
(Spanish). The base URL is the `handoff_base_url` string; production is HTTPS. A local HTTP test
server would also need cleartext allowed in a debug network-security configuration.
