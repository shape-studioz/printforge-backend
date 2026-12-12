# What has to change in `printforge-android`

Read of the app at commit `cf6bf13` (branch `prototype`). Grouped by whether it
**blocks** talking to a backend, **corrupts data** if left as is, or is **polish**.

The architecture is already right: `data/repository/Repositories.kt` is a clean seam and
Hilt's `DataModule` is the single binding point. Nothing in `ui/` should need to change
for networking — only for state (loading/error) and for the model fixes below.

---

## A. Blockers — the app cannot reach a server today

| # | Problem | Where | Fix |
|---|---|---|---|
| A1 | No HTTP stack at all | `app/build.gradle.kts`, `gradle/libs.versions.toml` | Add Retrofit 2 + OkHttp + `kotlinx-serialization-json` (or Ktor client). Add a `:data:remote` source set with `ApiService` interfaces mirroring `docs/API.md` |
| A2 | No `INTERNET` permission | `AndroidManifest.xml` (only `VIBRATE`) | Add `INTERNET` + `ACCESS_NETWORK_STATE`. Add a `network_security_config.xml` that forbids cleartext except `10.0.2.2` in debug |
| A3 | Sign-in is a local boolean | `SessionStore.signIn()` just writes `signed_in=true` | Replace with a real `AuthRepository`: call `/auth/login`, store tokens, expose `AuthState`. `signIn()` must take credentials and be able to fail |
| A4 | Login/Register never read their fields | `LoginScreen.kt:56-110`, `RegisterScreen.kt` | Move `email`/`password` into a `LoginViewModel`; add field validation, a loading state, and per-field + form-level error display. Right now `Continue with Google` is cosmetic — wire Credential Manager + `/auth/google` |
| A5 | No token storage or refresh | — | Tokens in DataStore encrypted with a Keystore-backed key. An OkHttp `Authenticator` refreshes on 401 with a single-flight mutex; a second 401 after refresh signs the user out |
| A6 | `currentUserId` is a constant | `ContentRepository.currentUserId` → `MockData.CURRENT_USER_ID` | Must come from the session. Make it nullable/`Flow<String?>` so screens can render a signed-out state |
| A7 | No loading/error state anywhere | every `*UiState` (e.g. `HomeUiState`, `ExploreUiState`) | Add `isLoading`, `isRefreshing`, `error: UiError?` to each UI state, plus retry. Today a failed call has nowhere to go |

## B. Data-model corruption risks — must change before the first real write

| # | Problem | Where | Fix |
|---|---|---|---|
| B1 | **Timestamps are display strings** — `postedAt = "Just now"`, `ChatMessage.time`, `AppNotification.at` | `Content.kt`, `Messaging.kt` | Store `Instant` (or epoch millis). Format in the UI with a `relativeTime()` helper. A string can't be sorted, paged on, or re-rendered after a minute passes |
| B2 | **Client generates post ids** — `newPostId() = "p-user-${System.currentTimeMillis()}"` | `MockContentRepository.kt:65` | The server owns ids. Keep a client `draftId` for the optimistic row, send it as `Idempotency-Key`, swap in the server id on success |
| B3 | **`NotificationBucket` is stored, not derived** | `Content.kt` | Server sends `bucket`, but it must be recomputed on the client too — a notification bucketed "Today" at 23:59 is wrong by 00:01 |
| B4 | **No viewer state on `Post`** — `likeCount` exists, `isLiked`/`isSaved` do not | `Content.kt` | Add `likedByMe`, `savedByMe`, `followingAuthor`. Without them the like button cannot render its own state, so optimistic updates are impossible |
| B5 | **`PrintRequest.id` is `Int`, `image` is `@DrawableRes Int`** | `PrintRequestModels.kt` | `id: String` (UUID), `media: List<PostMedia>` with remote URLs. `PrintRequestStore` (a global `mutableStateListOf` with `var nextId = 4`) must become a `PrintRequestRepository` interface + Hilt binding like every other feature |
| B6 | **`MockCommunity` holds a Compose `Color`** | `MockModels.kt` | Domain model carries `colorHex: String`; the UI maps it to `Color`. A framework type in a serialized model will not round-trip. Also rename off `Mock*` — `Community` |
| B7 | **`OwnedPrinter.rowId` is client-built** — `printerId + "#" + index` | `SessionStore.addPrinter` | Server-assigned UUID. The current scheme collides after a delete-then-add |
| B8 | **Onboarding answers live only in memory** | `DataStoreSessionStore` — only 3 booleans persist | Every step must `PUT /me/onboarding/step` as it completes. Today, killing the app mid-setup loses the printers, materials and interests the person picked |
| B9 | **Media is a local `content://` URI** | `PostMedia.uri` | Needs the upload flow: `POST /media/uploads` → PUT to GCS → commit → send `mediaIds`. Model needs `uploadState` (pending/uploading/failed/done) and a retry. `MediaPickerManager` must also take a persistable URI permission, or the URI dies when the app restarts |
| B10 | `AccountProfile.stats` is computed from mock lists | `ProfileViewModel`, `MyActivityViewModel` | Server-authoritative counters |

## C. Features in the app with no backend concept yet — decide now

| # | Gap | Recommendation |
|---|---|---|
| C1 | Profile shows follower-style stats but there is **no follow action anywhere** in the UI | Backend ships `follows` + `/users/:id/follow`. Add the button to `UserProfileSheet` and `ProfileScreen`, or drop the stat. Shipping a count nobody can change looks broken |
| C2 | `Answer.voteCount` renders but **nothing votes** | Add up/down on `PostDetailScreen`, wire `/answers/:id/vote` |
| C3 | **Accepting an answer** has no UI | It is the core of a Q&A app and the whole "Fixes" tab depends on it. Add an "Accept" affordance visible only to the post author |
| C4 | Tools (`print-log`, `filament-tracker`) are hardcoded lists | `ToolsScreen.kt:572` `LogEntry` is a local data class with sample rows. Wire to `/tools/*` so the data survives reinstall |
| C5 | Cost calculator constants are compiled in | Fetch `/tools/cost-defaults` with a bundled fallback, so electricity/labour rates change without a release |
| C6 | No push notifications | Add FCM, register the token at `/notifications/devices`, unregister on sign-out |
| C7 | `deleteAccount()` only clears DataStore | Must call `DELETE /me` first and only clear locally on success |
| C8 | No report/block anywhere | Play Store policy requires UGC reporting. Add a report sheet on posts, answers, comments and profiles |
| C9 | No pagination on the feed | `PrinterPagingSource` is the only Paging use. Feed, explore, communities, requests, messages all need `RemoteMediator` or at minimum cursor paging. A `StateFlow<ImmutableList<Post>>` holding the entire feed will not survive real data |
| C10 | Catalog CSVs are the source of truth | Keep them as the offline seed, but sync from `/catalog/*` using `ETag` + the `version` endpoint, so a new printer does not need an app release |

## D. Polish / hardening

- **D1** Offline cache: Room as the single source of truth behind the repositories, network writes queued with WorkManager. The UI already reads `StateFlow`, so this is invisible above the repository.
- **D2** `MockData`, `MockContentRepository`, `MockMessagingRepository`, `PrintRequestStore` move to `debugImplementation`/test fixtures so sample data cannot ship in release.
- **D3** `UserType`, `ExperienceLevel`, `Interest`, `Technology`, `Lifecycle` enums must decode unknown server values to an `Unknown` branch instead of throwing — otherwise adding one enum value server-side crashes every old client.
- **D4** `AccountOptions.technologies = ["FDM", "Resin / SLA", "SLS"]` disagrees with `Technology = { FFF, Resin }`, and `MakerMachine.technology` is a free `String`. Pick one vocabulary (`FFF | RESIN`) and make the display label a presentation concern.
- **D5** `PostDraft.toPost` parses free text into numbers (`parseDecimal`). Keep the parsing client-side for the live preview, but the server re-validates — never trust `nozzleTempC` from a client.
- **D6** Add Crashlytics or equivalent, plus a build-time `BASE_URL` per flavour (`debug` → `10.0.2.2`, `stage`, `release`).
- **D7** ProGuard/R8 is off in release (`isMinifyEnabled = false`). Turn it on with keep rules for the serialized models before shipping.
- **D8** `isMine` on `ChatMessage` should be derived from `senderId == currentUserId`, not stored — a stored flag is wrong the moment a message is cached and read by another account on the same device.

---

## Suggested client work order

1. **A1, A2, D6** — network module, build flavours. No behaviour change.
2. **B1, B4, B6, B7, D3, D4** — model cleanup, still against mocks. Tests stay green.
3. **A3, A4, A5, A6, B8** — real auth + resumable onboarding against phase 2/3 of the backend.
4. **C10 + phase 1** — catalog sync; proves the whole pipeline on read-only data.
5. **A7, C9** — loading/error states and cursor paging.
6. **B2, B9 + phase 4/5** — posting with media.
7. The rest, feature by feature, in backend phase order.
