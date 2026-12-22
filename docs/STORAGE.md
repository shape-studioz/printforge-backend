# Object storage setup

Three providers sit behind one port. `STORAGE_PROVIDER` picks which:

| | `r2` | `neon` (code default) | `gcs` |
|---|---|---|---|
| Account | a Cloudflare account | the Neon project you already have | a GCP project with billing |
| Region | automatic | `ap-southeast-1`, beside the database | wherever you make the bucket |
| Free | 10 GB storage, egress always free | 5 GB storage, 5 GB egress per project | 5 GB in US regions only |
| CDN | Cloudflare, via the public domain | none — put Cloudflare in front | Cloud CDN |
| Size cap at the edge | no (see below) | no (see below) | yes |

Switching is one environment variable. Nothing above `StorageServicePort` changes,
which is the whole reason the port exists.

## Cloudflare R2

R2 speaks S3, so the adapter is the AWS SDK pointed at
`https://<account id>.r2.cloudflarestorage.com` with region `auto`.

### In the Cloudflare dashboard

1. **R2 → Create bucket**, e.g. `printforge-media`. Location: automatic.
2. **Account ID**: shown on the R2 overview page (right-hand panel). → `R2_ACCOUNT_ID`
3. **R2 → Manage R2 API Tokens → Create API token**. Permission *Object Read & Write*,
   scoped to that one bucket. Cloudflare shows the **Access Key ID** and **Secret Access
   Key** once, copy both. → `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   (the token value itself is not used.)
4. **Bucket → Settings → Public access**. Either enable the *r2.dev subdomain*
   (`https://pub-<hash>.r2.dev`: rate-limited, for development) or connect a
   **custom domain** on a zone in your account (`https://media.example.com`: cached by
   Cloudflare's CDN, use this in production). → `R2_PUBLIC_BASE_URL`
5. CORS is not needed for the Android app, which is not a browser. Add a CORS policy
   allowing `PUT` only if a web client will upload directly.

### Environment

```
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=<32-hex account id>
R2_BUCKET=printforge-media
R2_ACCESS_KEY_ID=<access key id>
R2_SECRET_ACCESS_KEY=<secret access key>
R2_PUBLIC_BASE_URL=https://pub-xxxxxxxx.r2.dev
# R2_ENDPOINT=https://<account id>.eu.r2.cloudflarestorage.com   # EU jurisdiction buckets only
```

`STORAGE_PUBLIC_BASE_URL`, when set, overrides `R2_PUBLIC_BASE_URL`. Without either,
media endpoints answer `503 STORAGE_NOT_CONFIGURED`: the S3 endpoint does not serve
anonymous reads, so the API would otherwise hand out URLs that do not load.

Check with `GET /health/ready`: `checks.storage` should be
`{ "status": "configured", "bucket": "printforge-media" }`.

Switching providers does not move existing objects. Media URLs are built from each
row's `object_path` at read time, so after a switch every existing asset points at the
new bucket: copy old objects across with the same keys (e.g. `rclone copy`) or they will
404. A profile photo URL already saved on a user keeps its old host until re-uploaded.

## Neon Object Storage

The bucket is declared in `neon.ts` and created by `neon deploy`:

```typescript
buckets: { media: { access: "public_read" } }
```

`neon deploy` and `neon env pull` write `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_ENDPOINT_URL_S3` and `AWS_REGION` into `.env`. They are AWS-standard names on
purpose, so any S3 client finds them.

```
STORAGE_PROVIDER=neon
NEON_BUCKET=media
```

**Careful: `neon deploy` rewrites `DATABASE_URL` too**, back to the branch's default
database (`neondb`). This project keeps its schema in a database called `printforge`,
so re-point it after any deploy or pull:

```bash
npm run neon:env      # pulls, then puts the database name back
```

Two things differ from GCS and are worth knowing:

- **No edge size cap.** S3 presigned PUTs have no equivalent of
  `x-goog-content-length-range`, so an oversized upload is caught at commit rather than
  refused mid-flight. The guarantee survives — commit re-reads the object's real size
  and refuses a mismatch, and the sweeper removes anything never committed — but an
  oversized file occupies the bucket for up to a day first.
- **No CDN.** Every read is egress against the project's 5 GB monthly allowance, which
  is shared with the database. Put Cloudflare in front of `STORAGE_PUBLIC_BASE_URL`
  before serving real traffic.

# Google Cloud Storage setup

Uploads go **straight from the phone to GCS** with a V4 signed PUT. The API signs the
URL and verifies the result; the bytes never pass through this process. That is what
keeps a 100 MB video off the request path, out of the server's memory, and off the
egress bill twice.

## The three-step flow

```
1. POST /v1/media/uploads
   { kind: "post", contentType: "image/jpeg", sizeBytes: 2411233 }
   → { mediaId, uploadUrl, method: "PUT", headers: {...}, expiresAt }

2. PUT <uploadUrl>                        ← the phone does this, with those headers
   body: the file bytes

3. POST /v1/media/uploads/<mediaId>/commit
   { width: 3024, height: 4032 }
   → the committed asset, with its public url

4. POST /v1/posts  { ..., mediaIds: [mediaId] }
```

Step 3 is not a formality. Without it a client can be told "you may upload 2 MB of
JPEG", upload nothing, and a post ends up referencing an object that is not there. The
commit re-reads the object's real size and content type from the bucket and refuses
anything that does not match what was signed for.

## What the signature pins

The signed URL covers the object path, the HTTP method, the `Content-Type` **and** an
`x-goog-content-length-range` header. The client must send the headers back verbatim.
This means:

- the upload cannot be redirected to a different object,
- it cannot be stored as a different content type,
- the size limit is enforced at Google's edge, not after the bytes have already arrived
  and been paid for.

Object paths are generated server-side (`post/2026/12/12/<userId>/<uuid>.jpg`). A
client-supplied file name is a path-traversal and an overwrite primitive at once, and
the original name is not worth either.

## Creating the bucket

```bash
PROJECT=your-gcp-project
BUCKET=printforge-media

gcloud storage buckets create gs://$BUCKET \
  --project=$PROJECT \
  --location=asia-south1 \
  --uniform-bucket-level-access \
  --public-access-prevention=inherited

# Media on a community app is read by everyone, so objects are public-read and served
# through Cloud CDN. If you would rather keep the bucket private, drop this binding —
# the API already has `createSignedReadUrl` for that case.
gcloud storage buckets add-iam-policy-binding gs://$BUCKET \
  --member=allUsers --role=roles/storage.objectViewer

# CORS: the signed PUT is a cross-origin request from the app.
cat > /tmp/cors.json <<'JSON'
[{
  "origin": ["*"],
  "method": ["PUT", "GET", "HEAD"],
  "responseHeader": ["Content-Type", "x-goog-content-length-range"],
  "maxAgeSeconds": 3600
}]
JSON
gcloud storage buckets update gs://$BUCKET --cors-file=/tmp/cors.json
```

### Lifecycle rule

Object paths are date-prefixed so an age rule is trivial. This one is optional but worth
having as a backstop behind the sweeper:

```bash
cat > /tmp/lifecycle.json <<'JSON'
{"rule": [{"action": {"type": "Delete"}, "condition": {"age": 1, "matchesPrefix": ["tmp/"]}}]}
JSON
gcloud storage buckets update gs://$BUCKET --lifecycle-file=/tmp/lifecycle.json
```

## Service account

The API needs to sign URLs and read object metadata. It does **not** need to read or
write object data.

```bash
SA=printforge-api@$PROJECT.iam.gserviceaccount.com

gcloud iam service-accounts create printforge-api --project=$PROJECT

# objectAdmin covers create/get/delete on objects. Signing a V4 URL also needs the
# service account to be able to sign as itself.
gcloud storage buckets add-iam-policy-binding gs://$BUCKET \
  --member=serviceAccount:$SA --role=roles/storage.objectAdmin

gcloud iam service-accounts add-iam-policy-binding $SA \
  --member=serviceAccount:$SA --role=roles/iam.serviceAccountTokenCreator
```

**On GCP** (Cloud Run, GKE), attach the service account and leave
`GOOGLE_APPLICATION_CREDENTIALS` unset — workload identity is used and no key file ever
exists.

**Off GCP**, download a key and point `GOOGLE_APPLICATION_CREDENTIALS` at it. The key
file is in `.gitignore`; never commit it.

```bash
gcloud iam service-accounts keys create ./gcp-key.json --iam-account=$SA
```

## Environment

```
STORAGE_PROVIDER=gcs
GCS_PROJECT_ID=your-gcp-project
GCS_BUCKET=printforge-media
STORAGE_PUBLIC_BASE_URL=https://cdn.printforge.app    # or https://storage.googleapis.com/printforge-media
STORAGE_SIGNED_URL_TTL_SECONDS=900
STORAGE_MAX_IMAGE_BYTES=10485760
STORAGE_MAX_VIDEO_BYTES=104857600
GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json  # unset on GCP
```

The limits are `STORAGE_*` rather than `GCS_*` because they are the product's rules and
hold whichever store is behind them. The old `GCS_*` names still work when
`STORAGE_PROVIDER=gcs`.

With the chosen provider unconfigured the API still boots and every non-media endpoint works; media
endpoints answer `503 STORAGE_NOT_CONFIGURED`. That is deliberate, so local development
does not need a GCP project.

## Housekeeping

```bash
npm run sweep:media -- --hours=24 --limit=500
```

Deletes assets older than a day that are still `pending`, or committed but never
attached to anything. Database first, bucket second: a row marked deleted whose object
survives is a small bill, while an object deleted out from under a live row is a broken
image in someone's post.
