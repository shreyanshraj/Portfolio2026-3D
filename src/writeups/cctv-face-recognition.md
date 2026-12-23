---
project: cctv
slug: cctv-face-recognition
published: true
role: Solo project
summary: A serverless pipeline on AWS Lambda that finds and identifies faces in uploaded video. It processed a 100-video test load end to end in under 300 seconds.
---

## Problem and constraints

This was a solo project for my cloud computing class at Arizona State University. The goal was face
recognition on uploaded video: upload a video, and a moment later get back the name of the person in
it. The target was 100 videos processed end to end in under 300 seconds, tested with a generator
that uploads all 100. The professor provided the known-face data the matches are made against.

## Architecture

It's two Lambda functions joined by S3 buckets, with no servers or queues:

1. A video lands in the **input bucket**. The upload triggers the first function.
2. The **frame-extraction function** downloads the video, takes a frame with FFmpeg, and writes it
   to the **stage-1 bucket**: `test_01.mp4` becomes `test_01.jpg`.
3. When it succeeds, Lambda hands its result (the bucket and file name) to the second function,
   which reads it from `responsePayload`.
4. The **face-recognition function** downloads the frame, finds the face with MTCNN, turns it into
   an embedding with InceptionResnetV1 (pretrained on VGGFace2), and compares that with a stored
   set of known embeddings. The closest match by Euclidean distance is the answer.
5. It writes the name to the **output bucket**: `test_01.jpg` becomes `test_01.txt`.

Each function is stateless and only talks to the next through S3, so 100 uploads become 100
independent runs and Lambda scales them in parallel.

## Decisions and trade-offs

### Lambda and S3 events instead of servers

The assignment didn't mention Lambda, so serverless was my choice. Uploads come in bursts, and
Lambda runs each one in parallel with no servers to manage. S3 triggers the pipeline on upload, so
nothing polls and nothing runs while there's no work.

The trade-off was cold starts, and having to package PyTorch as a Docker image.

### The model in a container image

The recognition function needs PyTorch, torchvision, facenet-pytorch and OpenCV, which are too big
for a normal Lambda deployment package. It ships as a Docker image built on AWS's Python 3.9 Lambda
base image, with CPU-only builds of PyTorch, instead. Inside Lambda the only writable directory is
`/tmp`, so the model's cache points there before the pretrained weights are loaded:

```python
# Set environment variables for cache directories
os.environ['TORCH_HOME'] = '/tmp'

mtcnn = MTCNN(image_size=240, margin=0, min_face_size=20)
resnet = InceptionResnetV1(pretrained='vggface2', num_classes=None).eval()

face, prob = mtcnn(img, return_prob=True)
if face is not None:
    emb = resnet(face.unsqueeze(0)).detach()
    dist_list = [torch.dist(emb, emb_db).item() for emb_db in embedding_list]
    recognized_name = name_list[dist_list.index(min(dist_list))]
```

### One frame per video

The assignment specified one frame per video, so the extraction function takes a single frame
(`ffmpeg -vframes 1`) and each video produces one recognition result. For longer footage, I'd sample
frames at intervals, skip the ones without a clear face, and combine their matches.

## The hardest part

Cold starts. At first the pipeline was missing the 300-second target. The CloudWatch logs showed
that new Lambda instances starting up were adding the delay. Provisioned concurrency, which keeps
instances initialized and ready before requests arrive, was the main fix, and processing got about
40% faster.

## Results

- A 100-video test load processed end to end in under 300 seconds, meeting the target
- 100 frames extracted and 100 recognition results written, a 100% success rate
- About 40% faster processing after adding provisioned concurrency
- Scales automatically, with one independent Lambda run per uploaded video

## What I'd do next

- Add a "no match" threshold, so an unknown face isn't matched to the closest known person
- Load the models once per instance instead of on every call
- Put the model weights and the face data in the Docker image instead of downloading them at runtime
- GPU-based inference
- A REST API with API Gateway, a web dashboard for the results, and real-time security alerts with
  SES or SNS
