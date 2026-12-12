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
GCS_PROJECT_ID=your-gcp-project
GCS_BUCKET=printforge-media
GCS_PUBLIC_BASE_URL=https://cdn.printforge.app        # or https://storage.googleapis.com/printforge-media
GCS_SIGNED_URL_TTL_SECONDS=900
GCS_MAX_IMAGE_BYTES=10485760
GCS_MAX_VIDEO_BYTES=104857600
GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json  # unset on GCP
```

With `GCS_BUCKET` empty the API still boots and every non-media endpoint works; media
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
